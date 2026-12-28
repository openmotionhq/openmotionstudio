import { useEffect, useRef, useState, type ButtonHTMLAttributes } from 'react';
import type { FilmDeleteTarget, Mark, Reference } from '../../shared/api';
import type { SceneInfo } from '../../shared/preview';
import { Dialog } from './dialog';
import { sameSelection } from './outline';
import { usePreferences } from './preferences';
import { reason } from './reason';
import { editorShortcut } from './timeline';

type Item = Reference | Mark;
type History = 'undo' | 'redo';
type Edit = Reference | History;
export type EditButton = (item: Item) => Pick<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'onContextMenu' | 'onKeyDown'>;

/** Only identifiers cross the bridge, never a label, source range or replacement code. */
function target({ kind, scene, layer, line }: Reference): FilmDeleteTarget {
  if (kind === 'scene' && scene) return { kind, scene };
  if (kind === 'layer' && layer) return scene ? { kind, scene, layer } : { kind, layer };
  if (kind === 'line' && scene && line) return { kind, scene, line };
  throw new Error('Choose a scene, layer or line to delete.');
}

export function useFilmEdits({ active, version, scenes, busy, selected, marked, select, locate, remove, draft, notify }: {
  active: boolean;
  version?: number;
  scenes: SceneInfo[] | null;
  busy: boolean;
  selected: Reference | null;
  marked: boolean;
  select(ref: Reference): void;
  locate(mark: Mark): void;
  remove(mark: Mark): void;
  draft(ref: Reference, instruction: string): void;
  notify(message: { text: string; error: boolean; history?: History }): void;
}) {
  const { t } = usePreferences();
  const saving = useRef(false);
  const [menu, setMenu] = useState<{ item: Item; x: number; y: number } | null>(null);
  const [prompt, setPrompt] = useState<{ action: Edit; assistant?: boolean } | null>(null);
  useEffect(() => { setMenu(null); setPrompt(null); }, [version, active]);

  function request(action: Edit) {
    if (!active || saving.current) return;
    if (busy) return notify({ text: t('Wait for the current task to finish.'), error: false });
    // The outline keeps the previous film on screen while a new preview starts. History still works then.
    if (typeof action !== 'string' && !scenes) return notify({ text: t('A working preview is needed first.'), error: true });
    if (typeof action !== 'string' && action.kind === 'scene' && scenes?.length === 1) {
      return notify({ text: t('Keep at least one scene in the film.'), error: false });
    }
    if (marked || (typeof action !== 'string' && (action.kind === 'scene' || (action.kind === 'layer' && !action.scene)))) {
      setPrompt({ action });
    } else void apply(action);
  }

  async function apply(action: Edit) {
    setPrompt(null);
    if (!active || saving.current) return;
    if (busy) return notify({ text: t('Wait for the current task to finish.'), error: false });
    if (version === undefined) return notify({ text: t('A working preview is needed first.'), error: true });
    saving.current = true;
    try {
      const result = await window.studio.editFilmElement(version, typeof action === 'string' ? action : target(action));
      if (result === 'unsupported' && typeof action !== 'string') return setPrompt({ action, assistant: true });
      if (result !== 'done') return notify({ text: t('No deletion to undo or redo.'), error: false });
      const text = action === 'undo' ? t('Deletion undone.') : action === 'redo' ? t('Deletion redone.') : t('Deleted “{0}”.', { 0: action.label });
      notify({ text, error: false, history: action === 'undo' ? 'redo' : 'undo' });
    } catch (error) {
      notify({ text: reason(error), error: true });
    } finally {
      saving.current = false;
    }
  }

  function discard(item: Item) {
    setMenu(null);
    if ('kind' in item) request(item);
    else remove(item);
  }

  // Bind Delete to the actual button: neither the playhead nor a highlighted parent owns it.
  const button: EditButton = item => ({
    onClick: event => {
      event.currentTarget.focus({ preventScroll: true });
      if ('kind' in item) select(item);
      else locate(item);
    },
    onContextMenu: event => {
      if (!active) return;
      event.preventDefault();
      if ('kind' in item) select(item);
      setMenu({ item, x: event.clientX, y: event.clientY });
    },
    onKeyDown: event => {
      if (!active || event.repeat || event.shiftKey || !editorShortcut(event.nativeEvent)) return;
      if (event.key !== 'Delete' && !(event.key === 'Backspace' && navigator.platform.startsWith('Mac'))) return;
      if (event.currentTarget !== document.activeElement || ('kind' in item && !sameSelection(selected, item))) return;
      event.preventDefault();
      // React can reuse a numbered button for the next mark after removal.
      if (!('kind' in item)) event.currentTarget.blur();
      discard(item);
    },
  });

  function historyKey(event: KeyboardEvent) {
    if (!active || event.defaultPrevented || event.repeat || event.isComposing || event.altKey || event.key.toLowerCase() !== 'z') return;
    if (!(navigator.platform.startsWith('Mac') ? event.metaKey : event.ctrlKey)) return;
    if (document.querySelector('dialog[open], [role=dialog], .studio-settings, [role=menu]')) return;
    const focus = document.activeElement;
    if (focus !== document.body && !(focus instanceof HTMLButtonElement && focus.closest('.timeline-sheet, .outline, .stage'))) return;
    event.preventDefault();
    request(event.shiftKey ? 'redo' : 'undo');
  }

  const action = prompt?.action;
  const ref = typeof action === 'object' ? action : null;
  const scene = ref?.kind === 'scene' ? scenes?.find(s => s.id === ref.scene) : null;
  const title = prompt?.assistant ? t('Ask the assistant to delete this element?')
    : action === 'undo' ? t('Undo deletion') : action === 'redo' ? t('Redo deletion') : t('Delete “{0}”?', { 0: ref?.label });
  const overlay = menu ? (
    <div role="menu" className="film-edit-menu" style={{ left: Math.max(0, Math.min(innerWidth - 176, menu.x)), top: Math.max(0, Math.min(innerHeight - 48, menu.y)) }}>
      <button type="button" role="menuitem" className="button quiet" autoFocus onBlur={() => setMenu(null)}
        onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setMenu(null); } }}
        onClick={() => discard(menu.item)}>{t('Delete')}<kbd>{navigator.platform.startsWith('Mac') ? '⌫' : 'Del'}</kbd></button>
    </div>
  ) : prompt && action ? (
    <Dialog label={title} onClose={() => setPrompt(null)}>
      <div className="panel-intro film-edit-confirm">
        <h2>{title}</h2>
        {prompt.assistant ? <p>{t('This element cannot be isolated safely in the source. Review the request before sending it.')}</p> : <>
          {scene && <p>{t('This removes the scene, including {0} layers and {1} lines. Later scenes move up by {2} seconds.', { 0: scene.layers.length, 1: scene.lines.length, 2: Number(scene.duration.toFixed(3)) })}</p>}
          {ref?.kind === 'layer' && !ref.scene && <p>{t('This layer will be removed from every scene.')}</p>}
          {marked && <p>{t('Updating the preview clears unsent marks and picture references.')}</p>}
        </>}
      </div>
      <div className="dialog-actions">
        <button type="button" className="button" onClick={() => setPrompt(null)}>{t('Cancel')}</button>
        {prompt.assistant && ref ? <button type="button" className="button primary" onClick={() => {
          setPrompt(null);
          draft(ref, t('Delete only this element from the film: {0}. Keep the other elements and all media files.', { 0: JSON.stringify(target(ref)) }));
        }}>{t('Draft request')}</button> : <button type="button" className="button primary" disabled={busy} onClick={() => void apply(action)}>
          {action === 'undo' ? t('Undo') : action === 'redo' ? t('Redo') : t('Delete')}
        </button>}
      </div>
    </Dialog>
  ) : null;
  return { button, overlay, historyKey, request };
}
