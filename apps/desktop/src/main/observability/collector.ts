import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import type { AgentEvent, TurnUsage } from '../../shared/api';
import type { Trace, TraceReport, TraceScope, TurnTrace } from '../../shared/observability';
import { empty, type Packet, type Reply, type Query } from './protocol';
import { connect, type Detail } from './signals';

const label = (s: string) => typeof s === 'string' && /^[a-zA-Z0-9_.:+@-]+(?:\/[a-zA-Z0-9_.+@-]+){0,3}$/.test(s.slice(0,96))
  ? s.slice(0,96) : 'custom';
const toolLabel = (s: string) => typeof s === 'string' && /^[\w.:-]{1,96}$/.test(s) ? s : 'external';
const tokens = (u: TurnUsage): TurnUsage => ({
  input: u.input, output: u.output, reasoning: u.reasoning, cacheRead: u.cacheRead, cacheWrite: u.cacheWrite,
  calls: u.calls, seconds: u.seconds, model: u.model ? label(u.model) : undefined,
});

// All strings are bounded before queuing. Reserve the last slots for lifecycle events.
export class TraceBuffer {
  queue: Packet[] = [];
  dropped = 0;
  push(packet: Packet) {
    const kind = packet.event?.kind;
    const limit = kind === 'context' || kind === 'model' ? 3500 : kind === 'tool' || kind === 'build' ? 3900 : 4096;
    if (this.queue.length >= limit) { this.dropped++; return; }
    this.queue.push(packet);
  }
}

export class Observer {
  onAvailability?: (project: string, available: boolean) => void;
  private worker?: Worker;
  private timer?: NodeJS.Timeout;
  private failures = 0;
  private inTransit = 0;
  private serial = 0;
  private waiting = new Map<number, (report: TraceReport) => void>();
  readonly buffer = new TraceBuffer();
  private turn?: string;
  private session = '';
  private project = '';
  private agent = '';
  private previous?: number;
  private lastVersion?: number;
  private manual = false;
  private compact?: { at?: number; before?: number; reason?: Trace['reason']; threshold?: number };
  private tools = new Map<string, Trace>();
  private closed = false;
  constructor(private directory: () => string, private script = join(__dirname, 'observability.js')) {}

  private put(packet: Packet) {
    if (this.closed || this.failures >= 3) return;
    this.buffer.push(packet);
    if (!this.timer && !this.inTransit) {
      this.timer = setTimeout(() => { this.timer = undefined; this.flush(); }, 500);
      this.timer.unref();
    }
  }
  private flush() {
    if (!this.buffer.queue.length || this.inTransit) return;
    this.sendBatch(100);
  }
  private sendBatch(max: number) {
    const batch = this.buffer.queue.splice(0, max);
    if (!batch.length) return;
    const worker = this.open();
    if (!worker) { this.buffer.dropped += batch.length; return; }
    this.inTransit += batch.length;
    try { worker.postMessage({ batch }); }
    catch { this.failed(worker); }
  }
  private failed(worker: Worker) {
    if (this.worker !== worker) return;
    this.worker = undefined;
    this.failures++;
    this.onAvailability?.(this.project, false);
    this.buffer.dropped += this.inTransit;
    this.inTransit = 0;
    for (const finish of this.waiting.values()) finish(empty(true));
    void worker.terminate().catch(() => {});
  }
  private open() {
    if (this.worker) return this.worker;
    if (this.failures >= 3 || this.closed) return;
    try {
      const worker = new Worker(this.script, { workerData: { dir: this.directory() } });
      this.worker = worker;
      worker.on('error', () => this.failed(worker));
      worker.on('exit', () => this.failed(worker));
      worker.on('message', (reply: Reply) => {
        if (this.worker !== worker) return;
        if ('ack' in reply) {
          for (const project of reply.started ?? []) this.onAvailability?.(project, true);
          this.inTransit = Math.max(0, this.inTransit - reply.ack);
          this.flush();
        } else this.waiting.get(reply.id)?.(reply.report);
      });
      worker.unref();
      return worker;
    } catch { this.failures++; return; }
  }
  async query(project: string, scope: TraceScope, action: Query['action'] = 'read', offset = 0, selectedSession?: string): Promise<TraceReport> {
    if (this.waiting.size >= 4) return empty(true);
    const worker = this.open();
    if (!worker) return empty(true);
    if (action === 'clear') {
      this.previous = undefined;
      this.session = '';
    }
    if (action === 'flush' || action === 'clear') this.sendBatch(4096);
    else this.flush();
    const id = ++this.serial;
    const session = selectedSession ?? (project === this.project ? this.session : '');
    return new Promise(resolve => {
      const done = (report: TraceReport) => {
        clearTimeout(timeout);
        this.waiting.delete(id);
        report.dropped += this.buffer.dropped;
        // A worker restart or a previous unclean shutdown may have left an unfinished row.
        for (const turn of report.turns) {
          if (turn.id === this.turn && action === 'read') {
            for (const tool of this.tools.values()) turn.events.push({ ...tool, pending: true });
          }
          if (turn.status === 'active' && turn.start < performance.timeOrigin - 1) turn.status = 'interrupted';
        }
        resolve(report);
      };
      const timeout = setTimeout(() => { done(empty(true)); this.failed(worker); }, 3000);
      this.waiting.set(id, done);
      try { worker.postMessage({ id, project, scope, session, action, offset } satisfies Query); }
      catch { this.failed(worker); }
    });
  }
  async close() {
    clearTimeout(this.timer);
    if (this.worker || this.buffer.queue.length) await this.query('', 'project', 'flush');
    this.closed = true;
    const worker = this.worker;
    this.worker = undefined;
    await worker?.terminate().catch(() => {});
  }

  begin(project: string, agent: string, manual: boolean, version?: number) {
    if (this.turn) this.finish('interrupted');
    if (project !== this.project || agent !== this.agent || !this.session) {
      this.session = randomUUID();
      this.previous = undefined;
    }
    this.project = project;
    this.agent = agent;
    this.manual = manual;
    this.lastVersion = version;
    const start = Date.now();
    this.turn = randomUUID();
    this.put({ turn: this.turn, start: { id: this.turn, project, agent: label(agent), session: this.session, start, manual, status: 'active' },
      event: { kind: 'turn', at: start, version } });
  }
  boundary(project: string, agent: string, kind: 'reset' | 'switched') {
    this.begin(project, agent, false);
    this.add({ kind, at: Date.now() });
    this.finish('done');
    this.session = '';
  }
  attach<T extends (e: AgentEvent) => void>(emit: T): T {
    const id = this.turn;
    return connect(emit, detail => {
      if (id && this.turn === id) this.detail(detail);
    });
  }
  private add(event: Trace) {
    if (this.turn) this.put({ turn: this.turn, event });
  }
  private detail(d: Detail) {
    const at = Date.now();
    if (d.kind === 'compact-metadata') {
      const c = this.compact;
      this.compact = { ...c, before: d.before ?? c?.before, reason: d.reason ?? c?.reason };
      return;
    }
    if (d.kind === 'compact-start') {
      if (this.compact) return;
      this.compact = { at, before: d.before ?? this.previous, reason: this.manual ? 'manual' : d.reason, threshold: this.manual ? undefined : d.threshold };
      this.add({ kind: d.kind, ...this.compact, at });
      return;
    }
    if (d.kind === 'compact-failed') this.compact = undefined;
    if (d.kind === 'context') {
      if (this.manual) return;
      this.previous = d.used;
    }
    this.add({ ...d, kind: d.kind, at, source: 'agent', usage: d.usage && tokens(d.usage) });
  }
  detach() {
    this.session = '';
    this.previous = undefined;
  }
  handoff() { this.add({ kind: 'handoff', at: Date.now() }); }
  build(version: number, ok: boolean) {
    if (ok) this.lastVersion = version;
    this.add({ kind: 'build', version, ok, at: Date.now() });
  }
  end(usage: TurnUsage, files: number, status: TurnTrace['status'], cost?: number) {
    if (this.compact) this.detail({ kind: 'compact-failed' });
    this.add({ kind: 'end', at: Date.now(), files, usage: tokens(usage), cost });
    this.finish(status);
  }
  finish(status: TurnTrace['status']) {
    if (!this.turn) return;
    for (const e of this.tools.values()) this.add(e);
    this.tools.clear();
    this.put({ turn: this.turn, status });
    this.turn = undefined;
    this.compact = undefined;
  }
  event(e: AgentEvent) {
    if (!this.turn) return;
    switch (e.type) {
      case 'context':
        if (this.manual) break;
        this.previous = e.used;
        this.add({ kind: 'context', at: Date.now(), used: e.used, window: e.window, source: 'agent' });
        break;
      case 'marker': {
        const at = Date.now();
        if (e.marker === 'compacted') {
          const c = this.compact;
          this.add({ kind: e.marker, at, before: c?.before ?? this.previous, ms: c?.at === undefined ? undefined : at - c.at, threshold: c?.threshold,
            reason: this.manual ? 'manual' : c?.reason, source: this.agent === 'built-in' ? 'studio' : 'agent' });
        } else this.add({ kind: e.marker, at });
        this.previous = undefined;
        this.compact = undefined;
        break;
      }
      case 'retrying': this.add({ kind: 'retry', at: Date.now() }); break;
      case 'tool':
        if (this.tools.size < 512 && typeof e.id === 'string' && e.id.length <= 256) {
          this.tools.set(e.id, { kind: 'tool', at: Date.now(), name: toolLabel(e.name), frame: typeof e.at === 'number' ? e.at : undefined, version: this.lastVersion });
        } else this.buffer.dropped++;
        break;
      case 'tool-result': {
        const t = this.tools.get(e.id);
        if (t) {
          this.tools.delete(e.id);
          // Retain a category only. Tool payloads may contain project content or secrets.
          const text = e.ok || typeof e.text !== 'string' ? '' : e.text.slice(0, 384);
          const failure = e.ok ? undefined : /timed? ?out|超时/i.test(text) ? 'timeout'
            : /permission|denied|权限/i.test(text) ? 'permission' : /not found|ENOENT|不存在/i.test(text) ? 'missing'
            : /cancel|取消/i.test(text) ? 'cancelled' : /invalid|无效/i.test(text) ? 'invalid' : 'other';
          this.add({ ...t, ok: e.ok, failure, ms: Date.now() - t.at });
        }
        break;
      }
    }
  }
}
