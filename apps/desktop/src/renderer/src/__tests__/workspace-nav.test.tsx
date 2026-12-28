// @ts-expect-error jsdom ships no types. Keep plugin setup in Node.
import { JSDOM } from 'jsdom';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { WorkspaceNav, type Workspace } from '../workspace-nav';

let root: Root;
const tabs: Workspace[] = ['edit', 'voice', 'assets', 'browser'];
const props = {
  active: 'assets' as const, fixed: tabs.slice(0, 2), tabs, available: tabs, pending: null,
  activity: { browser: 'Reading' }, recording: false, onOpen: vi.fn(), onClose: vi.fn(),
};
const tab = (id: Workspace) => document.querySelector<HTMLElement>(`[data-workspace=${id}]`)!;

beforeEach(() => {
  props.onOpen.mockClear();
  const page: Window = new JSDOM('<!doctype html><main></main>').window;
  vi.stubGlobal('window', page);
  vi.stubGlobal('document', page.document);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('getComputedStyle', () => ({ paddingLeft: '0px', columnGap: '2px' }));
  root = createRoot(document.querySelector('main')!);
});

afterEach(() => {
  act(() => root.unmount());
  window.close();
  vi.unstubAllGlobals();
});

it('keeps browser activity beside the current workspace when fixed tabs overflow', () => {
  act(() => root.render(<WorkspaceNav {...props} browserStatus="busy" browserDetail="example.org" />));
  expect(tab('voice').ariaHidden).toBe('true');
  expect(tab('browser').ariaHidden).toBeNull();
  expect(tab('assets').querySelector('[aria-current]')).not.toBeNull();
  expect(tab('browser').querySelector('small')?.textContent).toBe('Reading');
  expect(tab('browser').querySelector('button')?.dataset.tip).toBe('Browser · Reading · example.org');
  expect(props.onOpen).not.toHaveBeenCalled();
});

it('keeps a compact browser clickable and expands it for approval', () => {
  act(() => root.render(<WorkspaceNav {...props} browserCompact browserStatus="idle" />));
  expect(tab('browser').dataset.compact).toBe('true');
  act(() => tab('browser').querySelector('button')!.click());
  expect(props.onOpen).toHaveBeenCalledWith('browser');
  act(() => root.render(<WorkspaceNav {...props} browserCompact browserStatus="approval" activity={{ browser: 'Confirm' }} />));
  expect(tab('browser').dataset.compact).toBeUndefined();
  expect(tab('browser').dataset.state).toBe('pending');
  expect(tab('browser').querySelector('small')?.textContent).toBe('Confirm');
});
