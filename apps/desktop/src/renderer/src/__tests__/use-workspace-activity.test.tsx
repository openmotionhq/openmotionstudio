// @ts-expect-error jsdom ships no types. Keep plugin setup in Node.
import { JSDOM } from 'jsdom';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { AgentEvent, BrowserState } from '../../../shared/api';
import { useWorkspaces } from '../use-workspaces';

let root: Root;
let current: ReturnType<typeof useWorkspaces>;
let agent: (event: AgentEvent) => void;
let browser: (state: Pick<BrowserState, 'driver'> & Partial<BrowserState>) => void;
let snapshot: typeof browser;
let voice: (progress: { done: number; of: number }) => void;
const locate = vi.fn();
function Probe({ narrated = false, book }: { narrated?: boolean; book?: string }) {
  current = useWorkspaces(['edit', 'browser', 'assets', 'motions', 'playbook', ...(narrated ? ['voice' as const] : [])], locate, book);
  return null;
}

beforeEach(() => {
  const page: Window = new JSDOM('<!doctype html>').window;
  vi.stubGlobal('window', page);
  vi.stubGlobal('document', page.document);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  Object.assign(page, { studio: {
    browserState: () => new Promise<Parameters<typeof browser>[0]>(resolve => { snapshot = resolve; }),
    onBrowserState: (listener: typeof browser) => { browser = listener; return vi.fn(); },
    onAgentEvent: (listener: typeof agent) => { agent = listener; return vi.fn(); },
    onVoiceProgress: (listener: typeof voice) => { voice = listener; return vi.fn(); },
  } });
  root = createRoot(document.createElement('div'));
  act(() => root.render(<Probe />));
});
afterEach(() => {
  act(() => root.unmount());
  window.close();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('keeps live recording ahead of a stale snapshot and stops when control returns', async () => {
  act(() => browser({ driver: 'agent' }));
  expect(current.activity.browser).toBe('The agent is browsing');
  act(() => browser({ driver: 'recording', seconds: 62 }));
  await act(async () => snapshot({ driver: 'person' }));
  expect(current).toMatchObject({ activity: { browser: 'Recording 1:02' }, recording: true });
  act(() => browser({ driver: 'person' }));
  expect(current).toMatchObject({ activity: {}, recording: false });
});

it('fixes Voice after the linked playbook without taking focus and drops it when narration is removed', () => {
  act(() => current.onOpen('assets'));
  act(() => root.render(<Probe narrated />));
  expect(current.tabs).toEqual(['edit', 'voice', 'assets']);
  expect(current.active).toBe('assets');
  act(() => root.render(<Probe narrated book="Weekly" />));
  expect(current.fixed).toEqual(['edit', 'playbook', 'voice']);
  act(() => current.onOpen('voice'));
  act(() => current.onClose('voice'));
  expect(current.active).toBe('voice');
  act(() => root.render(<Probe book="Weekly" />));
  expect(current.tabs).toEqual(['edit', 'playbook', 'assets']);
  expect(current.active).toBe('edit');
});

it('tracks overlapping calls by id, ignores manual narration and clears interrupted turns', () => {
  act(() => root.render(<Probe narrated />));
  act(() => voice({ done: 1, of: 2 }));
  expect(current.activity).toEqual({});
  act(() => {
    agent({ type: 'tool', id: 's', name: 'search_motions', summary: '' });
    agent({ type: 'tool', id: 'm', name: 'use_motion', summary: '' });
    agent({ type: 'tool', id: 'v', name: 'voice_lines', summary: '' });
  });
  expect(current.activity).toEqual({ motions: 'Adding a motion', voice: 'Generating narration' });
  act(() => {
    agent({ type: 'tool-result', id: 'm', ok: false, text: '' });
    voice({ done: 2, of: 3 });
  });
  expect(current.activity).toEqual({ motions: 'Searching for motions', voice: 'Voicing 2 of 3 lines' });
  act(() => agent({ type: 'end' }));
  expect(current.activity).toEqual({});
});

it('keeps a dismissed recording compact without taking focus on each tick', () => {
  act(() => browser({ driver: 'recording', seconds: 1 }));
  expect(current.tabs).toEqual(['edit', 'browser']);
  expect(current.active).toBe('edit');
  act(() => current.onClose('browser'));
  act(() => browser({ driver: 'recording', seconds: 2 }));
  expect(current.tabs).toEqual(['edit', 'browser']);
  expect(current.browserCompact).toBe(true);
  act(() => browser({ driver: 'person' }));
  act(() => browser({ driver: 'agent' }));
  expect(current.tabs).toEqual(['edit', 'browser']);
  act(() => current.onOpen('browser'));
  expect(current.browserCompact).toBe(false);
  act(() => browser({ driver: 'person' }));
  expect(current.tabs).toEqual(['edit', 'browser']);
});

it('shows the first call, keeps the tab between actions and expires only completed work', () => {
  vi.useFakeTimers();
  act(() => agent({ type: 'tool', id: 'a', name: 'browse_open', summary: '' }));
  expect(current.tabs).toContain('browser');
  act(() => browser({ driver: 'agent', activity: { operation: 'approval', host: 'example.com', startedAt: 1 } }));
  expect(current).toMatchObject({ browserStatus: 'approval', browserDetail: 'example.com', active: 'edit' });
  act(() => {
    browser({ driver: 'person', url: 'https://example.com/path?secret=123', title: 'Example' });
    agent({ type: 'tool-result', id: 'a', ok: true, text: '' });
    vi.advanceTimersByTime(6000);
  });
  expect(current.browserDetail).toBe('example.com · Example');
  expect(current.browserStatus).toBe('idle');
  act(() => agent({ type: 'end' }));
  expect(current.browserStatus).toBe('done');
  act(() => vi.advanceTimersByTime(5000));
  expect(current.tabs).not.toContain('browser');
});

it('keeps failures visible and never displays input or tool output', () => {
  act(() => {
    agent({ type: 'tool', id: 'a', name: 'browse_act', summary: 'secret' });
    browser({ driver: 'agent', activity: { operation: 'typing', startedAt: 1 } });
  });
  expect(current.activity.browser).toBe('Typing');
  act(() => {
    browser({ driver: 'person' });
    agent({ type: 'tool-result', id: 'a', ok: false, text: 'secret' });
    agent({ type: 'end' });
  });
  expect(current.browserStatus).toBe('failed');
  expect(current.browserDetail).toBe('');
  act(() => current.onClose('browser'));
  expect(current.tabs).not.toContain('browser');
  expect(current.browserStatus).toBeUndefined();
  act(() => agent({ type: 'tool', id: 'b', name: 'browse_open', summary: '' }));
  expect(current.browserCompact).toBe(false);
});

it('defers targeting until a person opens the request', () => {
  act(() => browser({ driver: 'agent' }));
  expect(current.active).toBe('edit');
  const request = { workspace: 'assets', target: 'media/logo.png', participation: true } as const;
  act(() => current.request(request, false));
  expect(current.pending).toBe('assets');
  expect(current.active).toBe('edit');
  expect(locate).not.toHaveBeenCalled();
  act(() => current.onOpen('assets'));
  expect(locate).toHaveBeenCalledWith(request);
  expect(current.pending).toBeNull();
});

it('keeps typing uninterrupted', () => {
  document.body.appendChild(document.createElement('textarea')).focus();
  act(() => browser({ driver: 'agent' }));
  expect(current.active).toBe('edit');
  expect(current.tabs).toContain('browser');
});
