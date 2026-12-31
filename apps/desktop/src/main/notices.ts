import { randomUUID } from 'node:crypto';
import type { WebContents } from 'electron';
import { EVENTS, type StudioNotice } from '../shared/api';

type Answer = { response: number; checkboxChecked: boolean };
const pending = new Map<WebContents, (id: string, answer: Answer) => void>();

export function hasQuestion(view: WebContents) { return pending.has(view); }

export function answerNotice(view: WebContents, id: string, response: number, checked: boolean) {
  pending.get(view)?.(id, { response, checkboxChecked: checked === true });
}

export function notify(view: WebContents, notice: StudioNotice) {
  if (!view.isDestroyed()) view.send(EVENTS.notice, notice);
}

// Only the originating view can resolve a decision. Losing the view never grants permission.
export function askStudio(view: WebContents, notice: StudioNotice): Promise<Answer> {
  const cancel = { response: notice.cancelId ?? 0, checkboxChecked: false };
  if (view.isDestroyed() || pending.has(view)) return Promise.resolve(cancel);
  const id = randomUUID();
  return new Promise(resolve => {
    const finish = (answer: Answer) => {
      pending.delete(view);
      view.off('destroyed', abandon);
      view.off('render-process-gone', abandon);
      view.off('did-navigate', abandon);
      resolve(answer);
    };
    const abandon = () => finish(cancel);
    pending.set(view, (token, answer) => {
      if (token !== id) return;
      const index = answer.response;
      finish(Number.isInteger(index) && index >= 0 && index < (notice.buttons?.length ?? 1) ? answer : cancel);
    });
    view.once('destroyed', abandon);
    view.once('render-process-gone', abandon);
    view.once('did-navigate', abandon);
    try { view.send(EVENTS.notice, { ...notice, id }); }
    catch { abandon(); }
  });
}
