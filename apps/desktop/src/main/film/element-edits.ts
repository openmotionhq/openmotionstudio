import { readFile } from 'node:fs/promises';
import type { FilmDeleteTarget } from '../../shared/api';
import { writablePath } from '../agent/tools';
import { NOTE_MAX_BYTES, ProjectHistory } from '../history';
import { studioTranslator } from '../providers';
import { deleteElement } from './delete-element';
import { checkFilmEdit, FILM } from './film';

function deleteTarget(value: unknown): FilmDeleteTarget {
  const id = (v: unknown): v is string => typeof v === 'string' && !!v.trim() && v.length <= 1024;
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const { kind, scene, layer, line } = value as Record<string, unknown>;
    if (kind === 'scene' && id(scene)) return { kind, scene };
    if (kind === 'layer' && id(layer) && (scene === undefined || id(scene))) return { kind, layer, scene };
    if (kind === 'line' && id(scene) && id(line)) return { kind, scene, line };
  }
  throw new Error('Choose a scene, layer or line to delete.');
}

/** A short per-open-film undo chain. Project History keeps every committed version across sessions. */
export class ElementEdits {
  private versions: string[] = [];
  private at = -1;

  async apply(dir: string, source: Buffer, action: unknown, checkCurrent: () => void, rebuild: () => Promise<void>) {
    const target = action === 'undo' || action === 'redo' ? action : deleteTarget(action);
    if (source.length > NOTE_MAX_BYTES) return typeof target === 'string' ? 'empty' : 'unsupported';
    if (!source.equals(await readFile(await writablePath(dir, FILM)))) throw new Error('The film changed. Select the element again.');
    const before = source.toString('utf8');
    if (this.versions[this.at] !== before) {
      this.versions = [before];
      this.at = 0;
    }
    const next = this.at + (target === 'undo' ? -1 : 1);
    const after = typeof target === 'string' ? this.versions[next] : deleteElement(before, target);
    if (after === undefined) return 'empty';
    if (after === null) return 'unsupported';
    const failed = 'The edited film could not be built. Nothing was changed.';
    try {
      await checkFilmEdit(dir, after);
    } catch (cause) {
      throw new Error(failed, { cause });
    }
    const t = await studioTranslator();
    const history = new ProjectHistory(dir, t(target === 'undo' ? 'Undo deletion' : target === 'redo' ? 'Redo deletion' : 'Delete an element'));
    checkCurrent();
    // History refuses links, checks the expected bytes again and journals both sides before atomic replacement.
    await history.write(FILM, after, before);
    try {
      await rebuild();
    } catch (cause) {
      // A dependency can change after preflight. Never roll back over someone else's subsequent edit.
      await history.write(FILM, before, after);
      throw new Error(failed, { cause });
    }
    if (typeof target === 'string') this.at = next;
    else {
      this.versions.length = next;
      this.versions.push(after);
      if (this.versions.length > 21) this.versions.shift(); // Current source plus twenty undo steps.
      this.at = this.versions.length - 1;
    }
    return 'done';
  }
}
