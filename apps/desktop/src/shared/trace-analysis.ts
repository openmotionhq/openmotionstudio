import type { Trace, TurnTrace } from './observability';

export function ordered(turn: TurnTrace) {
  return [...turn.events].sort((a,b) => a.at - b.at);
}

export interface Compression {
  turn: TurnTrace;
  event: Trace;
  after?: number;
  delta?: number;
  percent?: number;
  reads: number;
  resumeMs?: number;
}

// A summary request's input is not the next conversation. Pair with the next ordinary
// sample in the same session only, stopping at each context discontinuity.
export function compressions(turns: TurnTrace[]) {
  const results: Compression[] = [];
  const pending = new Map<string, Compression>();
  for (const turn of [...turns].reverse()) {
    for (const e of ordered(turn)) {
      const id = turn.session;
      if (['recovered', 'reset', 'switched', 'truncated'].includes(e.kind)) pending.delete(id);
      if (e.kind === 'compacted') {
        const row: Compression = { turn, event: e, reads: 0 };
        pending.set(id, row);
        results.push(row);
        continue;
      }
      const row = pending.get(id);
      if (!row || turn.manual) continue;
      if (e.kind === 'context' && e.used !== undefined && row.after === undefined) {
        row.after = e.used;
        if (row.event.before) {
          row.delta = row.event.before - e.used;
          row.percent = 100 * row.delta / row.event.before;
        }
      }
      if (turn === row.turn && e.kind === 'tool') {
        row.resumeMs ??= e.at - row.event.at;
        if (e.name === 'read_file') row.reads++;
      }
    }
  }
  return results.reverse();
}

export function toolStats(events: Trace[]) {
  const groups = new Map<string, { count: number; errors: number; ms?: number }>();
  for (const e of events) {
    if (e.kind !== 'tool' || !e.name) continue;
    const g = groups.get(e.name) ?? { count: 0, errors: 0 };
    g.count++;
    if (e.ok === false) g.errors++;
    if (e.ms !== undefined) g.ms = (g.ms ?? 0) + e.ms;
    groups.set(e.name, g);
  }
  return [...groups].sort((a,b) => (b[1].ms ?? 0) - (a[1].ms ?? 0));
}

export function creation(events: Trace[]) {
  let version: number | undefined;
  const frames: number[] = [];
  const seen = new Set<string>();
  let repeats = 0, builds = 0, failed = 0;
  for (const e of events) {
    if (e.kind === 'build') { builds++; if (!e.ok) failed++; }
    if (e.kind !== 'tool' && e.version !== undefined && e.ok !== false) version = e.version;
    if (e.kind !== 'tool' || e.frame === undefined || e.name !== 'still') continue;
    frames.push(e.frame);
    const v = e.version ?? version;
    const id = v + '/' + e.frame;
    if (v !== undefined && seen.has(id)) repeats++;
    seen.add(id);
  }
  return { builds, failed, repeats, frames };
}
