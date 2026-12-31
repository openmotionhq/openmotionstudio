import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import type { TraceReport, TurnTrace } from '../../shared/observability';
import type { Packet, Query } from './protocol';
import { empty } from './protocol';

const day = 86400000;
const key = (path: string) => createHash('sha256').update(path).digest('hex').slice(0, 24);
const pageSize = 40;
const compact = new Set(['turn', 'end', 'compacted', 'compact-failed', 'reset', 'recovered', 'switched']);

export class TraceStore {
  private db: DatabaseSync;
  private lastPruned = 0;
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`PRAGMA busy_timeout=1500; PRAGMA auto_vacuum=INCREMENTAL;
      PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA wal_autocheckpoint=256;
      CREATE TABLE IF NOT EXISTS turns (
        id TEXT PRIMARY KEY, project TEXT, session TEXT, start INTEGER, tier INTEGER, data TEXT
      );
      PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS metrics (
        id TEXT PRIMARY KEY REFERENCES turns(id) ON DELETE CASCADE,
        model TEXT, elapsed INTEGER, calls INTEGER, errors INTEGER, tools INTEGER, cuts INTEGER, samples INTEGER
      );
      CREATE INDEX IF NOT EXISTS recent ON turns(start);
      CREATE INDEX IF NOT EXISTS by_project ON turns(project,start);
      CREATE INDEX IF NOT EXISTS by_session ON turns(session,start);`);
  }
  close() { this.db.close(); }
  write(batch: Packet[]) {
    const dirty = new Map<string, TurnTrace>();
    const read = this.db.prepare('SELECT data FROM turns WHERE id=?');
    const metrics = this.db.prepare('INSERT OR REPLACE INTO metrics VALUES(?,?,?,?,?,?,?,?)');
    const save = this.db.prepare('INSERT OR REPLACE INTO turns VALUES(?,?,?,?,0,?)');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const p of batch) {
        let turn = dirty.get(p.turn);
        if (p.start) turn = { ...p.start, project: key(p.start.project), events: [], dropped: 0 };
        if (!turn) {
          const row = read.get(p.turn);
          if (!row) continue;
          turn = JSON.parse(String(row.data)) as TurnTrace;
        }
        if (p.status) turn.status = p.status;
        if (p.event) {
          // Bound pathological turns even when the producer is slower than the worker.
          if (turn.events.length < 4096 || (turn.events.length < 4224 && compact.has(p.event.kind))) turn.events.push(p.event);
          else if (p.event.kind === 'end') { turn.events.pop(); turn.events.push(p.event); turn.dropped++; }
          else turn.dropped++;
        }
        dirty.set(p.turn, turn);
      }
      for (const t of dirty.values()) {
        save.run(t.id, t.project, t.session, t.start, JSON.stringify(t));
        if (t.status === 'active' || t.events.some(e => e.kind === 'reset' || e.kind === 'switched')) continue;
        const end = t.events.findLast(e => e.kind === 'end');
        const count = (kind: string) => t.events.reduce((n,e) => n + Number(e.kind === kind), 0);
        metrics.run(t.id, end?.usage?.model ?? t.agent, Math.max(0,(end?.at ?? t.start) - t.start),
          end?.usage?.calls || null, Number(t.status === 'failed'), count('tool'), count('compacted'), count('context'));
      }
      this.db.exec('COMMIT');
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
    if (Date.now() - this.lastPruned > 3600000) this.prune(Date.now());
  }
  prune(now: number) {
    this.lastPruned = now;
    this.db.prepare('DELETE FROM turns WHERE start < ?').run(now - 365 * day);
    const update = this.db.prepare('UPDATE turns SET tier=?, data=? WHERE id=?');
    for (const tier of [2, 1]) {
      for (const row of this.db.prepare('SELECT data FROM turns WHERE start < ? AND tier < ? LIMIT 500').all(now - (tier === 2 ? 180 : 30) * day, tier)) {
        const turn = JSON.parse(String(row.data)) as TurnTrace;
        turn.events = turn.events.filter(e => tier === 2 ? e.kind === 'end' : compact.has(e.kind));
        update.run(tier, JSON.stringify(turn), turn.id);
      }
    }
    const size = () => Number(this.db.prepare('SELECT (page_count-freelist_count)*page_size AS bytes FROM pragma_page_count,pragma_freelist_count,pragma_page_size').get()?.bytes);
    while (size() > 490 * 1024 * 1024) {
      if (!this.db.prepare('DELETE FROM turns WHERE id IN (SELECT id FROM turns ORDER BY start LIMIT 100)').run().changes) break;
    }
    this.db.exec('PRAGMA incremental_vacuum(512)');
  }
  query(q: Query): TraceReport {
    if (q.action === 'flush') return empty();
    if (Date.now() - this.lastPruned > 3600000) this.prune(Date.now());
    const project = key(q.project);
    if (q.action === 'available') {
      return { ...empty(), available: !!this.db.prepare('SELECT 1 FROM turns WHERE project=? LIMIT 1').get(project) };
    }
    if (q.action === 'clear') {
      this.db.prepare('DELETE FROM turns WHERE project=?').run(project);
      return empty();
    }
    if (q.action === 'marker') {
      let index = q.offset;
      let offset = 0;
      for (const row of this.db.prepare(`SELECT id, coalesce(cuts,(SELECT count(*) FROM json_each(turns.data,'$.events') WHERE json_extract(value,'$.kind')='compacted')) AS cuts FROM turns LEFT JOIN metrics USING(id) WHERE project=? AND tier<2 ORDER BY start DESC,id DESC`).iterate(project)) {
        const count = Number(row.cuts ?? 0);
        if (index < count) return { ...empty(), offset, markerIndex: index, target: String(row.id) };
        index -= count;
        offset++;
      }
      return empty();
    }
    if (q.action === 'history') {
      // Read the selected session even where it crosses the ordinary report page boundary.
      const turns: TurnTrace[] = [];
      for (const row of this.db.prepare('SELECT data FROM turns WHERE session=? ORDER BY start DESC,id DESC').iterate(q.session)) {
        const turn = JSON.parse(String(row.data)) as TurnTrace;
        turn.events = turn.events.filter(e => ['context','compacted','reset','recovered','truncated','switched','turn','end'].includes(e.kind));
        turns.push(turn);
      }
      return { turns, more: false, dropped: 0, projectKey: project };
    }
    const [where, args] = q.scope === 'session' ? ['session=?', [q.session]] as const :
      q.scope === 'project' ? ['project=?', [project]] as const :
      ['start>=?', [q.scope === 'all' ? 0 : Date.now() - day * (q.scope === 'week' ? 7 : 1)]] as const;
    const rows = this.db.prepare(`SELECT data FROM turns WHERE ${where} ORDER BY start DESC, id DESC LIMIT ? OFFSET ?`).iterate(...args, pageSize + 1, q.offset);
    const turns: TurnTrace[] = [];
    let bytes = 0;
    let more = false;
    for (const row of rows) {
      const data = String(row.data);
      if (turns.length === pageSize || (bytes && bytes + data.length > 1500000)) { more = true; break; }
      bytes += data.length;
      turns.push(JSON.parse(data));
    }
    // Scan the small per-task rows, never decode history to compute a dashboard.
    const from = `FROM metrics JOIN turns USING(id) WHERE ${where}`;
    const totals = this.db.prepare(`SELECT count(*) tasks, coalesce(sum(errors),0) failures, coalesce(sum(elapsed),0) elapsed,
      coalesce(sum(tools),0) tools, coalesce(sum(cuts),0) cuts, coalesce(sum(samples),0) samples ${from}`).get(...args);
    const daily = this.db.prepare(`SELECT date(start/1000,'unixepoch','localtime') date, count(*) tasks, sum(elapsed) elapsed
      ${from} GROUP BY date ORDER BY date DESC LIMIT 30`).all(...args);
    const models = this.db.prepare(`SELECT model, count(*) tasks, sum(elapsed) elapsed, sum(calls) calls
      ${from} GROUP BY model ORDER BY tasks DESC LIMIT 50`).all(...args);
    const total = Number(this.db.prepare(`SELECT count(*) n FROM turns WHERE ${where}`).get(...args)?.n);
    return { turns, total, projectKey: project, more, dropped: turns.reduce((n,t) => n + t.dropped, 0),
      totals: totals as TraceReport['totals'], daily: daily as TraceReport['daily'], models: models as TraceReport['models'] };
  }
}
