import type { Trace } from '../../shared/observability';

// Associate native protocol details with a turn without adding messages to the agent transcript.
export type Detail = Pick<Trace, 'reason' | 'used' | 'window' | 'usage' | 'ms' | 'before' | 'threshold' | 'firstTokenMs'> & {
  kind: 'compact-start' | 'compact-metadata' | 'compact-failed' | 'model' | 'context' | 'handoff' | 'truncated';
};
const sinks = new WeakMap<object, (event: Detail) => void>();
export function connect<T extends object>(emit: T, sink: (event: Detail) => void): T {
  sinks.set(emit, sink);
  return emit;
}
export function signalDetail(emit: object, event: Detail) {
  // Native metadata is best effort, including on unknown local protocol versions.
  try { sinks.get(emit)?.(event); } catch { /* The agent must still receive the original response. */ }
}
