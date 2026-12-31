import type { Trace, TraceReport, TraceScope, TurnTrace } from '../../shared/observability';

export interface Packet {
  turn: string;
  start?: Omit<TurnTrace, 'events' | 'dropped'>;
  status?: TurnTrace['status'];
  event?: Trace;
}
export type Query = { id: number; project: string; session: string; scope: TraceScope; action: 'history' | 'marker' | 'available' | 'read' | 'clear' | 'flush'; offset: number };
export type Request = { batch: Packet[] } | Query;
export type Reply = { ack: number; started?: string[] } | { id: number; report: TraceReport };
export const empty = (unavailable = false): TraceReport => ({ turns: [], dropped: 0, more: false, unavailable });
