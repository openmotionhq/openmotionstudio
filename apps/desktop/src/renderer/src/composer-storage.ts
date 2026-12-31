import type { SavedComposer } from '../../shared/api';

// Each editor has its own renderer. Keep the writer alive across assistant remounts.
let pending: SavedComposer | null | undefined;
let writing: Promise<boolean> | undefined;
let timer: number | undefined;

export function rememberComposer(value: SavedComposer) {
  pending = value.entry.text || value.entry.quotes?.length || value.entry.task || value.refs.length ? value : null;
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void flushComposer(), 200);
}

export function flushComposer(): Promise<boolean> {
  window.clearTimeout(timer);
  if (writing) return writing;
  writing = drain().finally(() => { writing = undefined; });
  return writing;
}

async function drain() {
  while (pending !== undefined) {
    const value = pending;
    pending = undefined;
    try {
      await window.studio.saveComposer(value);
    } catch {
      if (pending === undefined) pending = value;
      return false;
    }
  }
  return true;
}
