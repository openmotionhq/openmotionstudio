import type { TurnUsage } from './api';

export type TraceKind = 'turn' | 'tool' | 'context' | 'build' | 'retry' | 'compact-start' | 'compact-failed' |
  'compacted' | 'recovered' | 'switched' | 'reset' | 'end' | 'model' | 'handoff' | 'truncated';
export interface Trace {
  kind: TraceKind;
  at: number;
  ms?: number;
  name?: string;
  ok?: boolean;
  frame?: number;
  version?: number;
  used?: number;
  window?: number;
  before?: number;
  threshold?: number;
  firstTokenMs?: number;
  reason?: 'limit' | 'manual' | 'auto';
  source?: 'agent' | 'studio' | 'inferred';
  files?: number;
  pending?: boolean;
  failure?: 'timeout' | 'permission' | 'missing' | 'cancelled' | 'invalid' | 'other';
  usage?: TurnUsage;
  cost?: number;
}
export interface TurnTrace {
  id: string;
  project: string;
  session: string;
  agent: string;
  start: number;
  status: 'active' | 'done' | 'stopped' | 'failed' | 'interrupted';
  manual: boolean;
  events: Trace[];
  dropped: number;
}
export type TraceScope = 'project' | 'session' | 'day' | 'week' | 'all';
export interface TraceReport {
  turns: TurnTrace[];
  // Presentation only. Task labels are joined in memory and never stored or exported.
  labels?: Record<string, string>;
  projectKey?: string;
  total?: number;
  offset?: number;
  target?: string;
  markerIndex?: number;
  dropped: number;
  more: boolean;
  unavailable?: boolean;
  available?: boolean;
  totals?: { tasks: number; failures: number; elapsed: number; tools: number; cuts: number; samples: number };
  daily?: { date: string; tasks: number; elapsed: number }[];
  models?: { model: string; tasks: number; elapsed: number; calls?: number }[];
}
export type TraceAction = 'history' | 'marker' | 'available' | 'read' | 'clear' | 'export';
