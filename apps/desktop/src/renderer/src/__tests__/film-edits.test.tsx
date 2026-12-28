// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Mark, Reference } from '../../../shared/api';
import { useFilmEdits } from '../use-film-edits';

const mark: Mark = { t: 0, box: { x: 0, y: 0, w: 1, h: 1 }, element: null, note: '' };
const layer: Reference = { kind: 'layer', label: 'Title', layer: 'title', scene: 'a' };
const edit = vi.fn(), remove = vi.fn(), draft = vi.fn(), notify = vi.fn();
let root: Root;

function Probe({ item = layer, scenes = 2, busy = false }: { item?: Reference | Mark; scenes?: number | null; busy?: boolean }) {
  const [selected, select] = useState<Reference | null>(null);
  const edits = useFilmEdits({
    active: true, version: 8, busy, selected, marked: false, remove, draft, notify, select, locate: vi.fn(),
    scenes: scenes === null ? null : ['a', 'b'].slice(0, scenes).map((id, start) => ({ id, start, duration: 1, layers: [], lines: [] })),
  });
  return <div className="outline" onKeyDown={e => edits.historyKey(e.nativeEvent)}>
    <button {...edits.button(item)} /><textarea />{edits.overlay}
  </div>;
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('studio', { editFilmElement: edit.mockResolvedValue('done') });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  root = createRoot(document.body.appendChild(document.createElement('div')));
});
afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const button = () => document.querySelector('button')!;
const press = async (options: KeyboardEventInit = {}) => act(async () => {
  document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true, ...options }));
});

it('requires selection and focus, then sends just the scoped identifier and offers undo', async () => {
  act(() => root.render(<Probe />));
  button().focus();
  await press();
  expect(edit).not.toHaveBeenCalled();
  act(() => button().click());
  await press();
  expect(edit).toHaveBeenCalledWith(8, { kind: 'layer', scene: 'a', layer: 'title' });
  expect(notify).toHaveBeenCalledWith(expect.objectContaining({ history: 'undo' }));
  act(() => root.render(<Probe scenes={null} />));
  await press();
  expect(edit).toHaveBeenCalledTimes(1);
  await press({ key: 'z', ctrlKey: true });
  expect(edit).toHaveBeenLastCalledWith(8, 'undo');
  await press({ key: 'Z', ctrlKey: true, shiftKey: true });
  expect(edit).toHaveBeenLastCalledWith(8, 'redo');
  document.querySelector('textarea')!.focus();
  await press({ key: 'z', ctrlKey: true });
  expect(edit).toHaveBeenCalledTimes(3);
});

it('removes only a focused mark, never on modified, repeated or composing keys', async () => {
  act(() => root.render(<Probe item={mark} />));
  act(() => button().click());
  for (const options of [{ repeat: true }, { shiftKey: true }, { ctrlKey: true }, { key: 'Backspace' }, { isComposing: true }]) await press(options);
  expect(remove).not.toHaveBeenCalled();
  await press();
  expect(remove).toHaveBeenCalledWith(mark);
  expect(document.activeElement).not.toBe(button());
  expect(edit).not.toHaveBeenCalled();
});

it('blocks the last scene and waits for confirmation before deleting from a context menu', async () => {
  const item: Reference = { kind: 'scene', scene: 'a', label: 'Opening' };
  act(() => root.render(<Probe item={item} scenes={1} />));
  act(() => button().click());
  await press();
  expect(notify).toHaveBeenCalledWith(expect.objectContaining({ text: 'Keep at least one scene in the film.' }));
  act(() => root.render(<Probe item={item} />));
  act(() => { button().dispatchEvent(new MouseEvent('contextmenu', { bubbles: true })); });
  act(() => document.querySelector<HTMLButtonElement>('[role=menuitem]')!.click());
  expect(edit).not.toHaveBeenCalled();
  await act(async () => document.querySelector<HTMLButtonElement>('dialog .primary')!.click());
  expect(edit).toHaveBeenCalledWith(8, { kind: 'scene', scene: 'a' });
});

it('confirms a global layer on Mac Backspace and keeps the source intact on cancel', async () => {
  vi.stubGlobal('navigator', { platform: 'MacIntel' });
  act(() => root.render(<Probe scenes={0} item={{ kind: 'layer', layer: 'ground', label: 'Ground' }} />));
  act(() => button().click());
  await press({ key: 'Backspace' });
  expect(document.querySelector('dialog')?.textContent).toContain('every scene');
  act(() => document.querySelector<HTMLButtonElement>('dialog button')!.click());
  expect(edit).not.toHaveBeenCalled();
  expect(document.querySelector('dialog')).toBeNull();
});

it('keeps dynamic deletion an explicit draft and blocks writes during agent work', async () => {
  act(() => root.render(<Probe busy />));
  act(() => button().click());
  await press();
  expect(edit).not.toHaveBeenCalled();
  act(() => root.render(<Probe />));
  edit.mockResolvedValueOnce('unsupported');
  await press();
  expect(draft).not.toHaveBeenCalled();
  act(() => document.querySelector<HTMLButtonElement>('dialog .primary')!.click());
  expect(draft).toHaveBeenCalledWith(layer, expect.stringContaining('"layer":"title"'));
});
