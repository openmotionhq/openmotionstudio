import { EventEmitter } from 'node:events';
import type { WebContents } from 'electron';
import { expect, it, vi } from 'vitest';
import { answerNotice, askStudio, hasQuestion, notify } from '../notices';

function surface() {
  const send = vi.fn();
  const view = Object.assign(new EventEmitter(), { isDestroyed: () => false, send }) as unknown as WebContents;
  return { view, send };
}

const question = { type: 'question', message: 'Save?', buttons: ['Cancel', 'Save', 'Save both'], cancelId: 0 } as const;
const ask = (view: WebContents) => askStudio(view, { ...question, buttons: [...question.buttons] });

it('accepts one decision only from its own view, including the checkbox and third option', async () => {
  const { view, send } = surface();
  const answer = ask(view);
  const id = send.mock.calls[0]![1].id;
  answerNotice(surface().view, id, 1, false);
  answerNotice(view, 'old', 1, true);
  expect(hasQuestion(view)).toBe(true);
  answerNotice(view, id, 2, true);
  expect(await answer).toEqual({ response: 2, checkboxChecked: true });
  expect(hasQuestion(view)).toBe(false);
});

it('does not block on a toast or replace an outstanding decision', async () => {
  const { view } = surface();
  notify(view, { type: 'info', message: 'Done' });
  expect(hasQuestion(view)).toBe(false);
  const first = ask(view);
  expect((await ask(view)).response).toBe(0);
  view.emit('destroyed');
  expect((await first).response).toBe(0);
  expect(hasQuestion(view)).toBe(false);
});

it('uses the explicit cancel option if the view goes away', async () => {
  const { view } = surface();
  const answer = askStudio(view, { type: 'info', message: 'Hide?', buttons: ['Hide', 'Stay'], cancelId: 1 });
  view.emit('render-process-gone');
  expect((await answer).response).toBe(1);
  expect(view.listenerCount('destroyed')).toBe(0);
});
