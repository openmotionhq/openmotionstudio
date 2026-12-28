// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import type { ToPreview } from '../../shared/preview';
import '../pick';

it('reports hover bounds without replacing the picked element or resetting its draft', () => {
  document.body.innerHTML = '<h1>Title</h1><p>Caption</p>';
  const title = document.querySelector('h1')!;
  const caption = document.querySelector('p')!;
  for (const element of [title, caption]) {
    element.style.opacity = '1';
    element.getBoundingClientRect = () => new DOMRect(0, 0, innerWidth / 2, innerHeight / 4);
  }
  Object.defineProperty(document, 'fonts', { value: [], configurable: true });
  document.elementsFromPoint = x => [x > innerWidth / 4 ? caption : title];
  const reply = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
  const send = (data: ToPreview) => window.dispatchEvent(new MessageEvent('message', { source: window, data }));
  send({ type: 'oms:pick', x: 0.1, y: 0.1 });
  send({ type: 'oms:tweak', styles: {}, text: 'Draft' });
  send({ type: 'oms:hover', x: 0.4, y: 0.1, request: 7 });
  expect(reply).toHaveBeenLastCalledWith({
    type: 'oms:hovered', tag: 'p', request: 7, box: { x: 0, y: 0, w: 0.5, h: 0.25 },
  }, '*');
  expect(title.textContent).toBe('Draft');
  send({ type: 'oms:tweak', styles: {}, text: 'Revised' });
  expect(title.textContent).toBe('Revised');
  expect(caption.textContent).toBe('Caption');
  reply.mockRestore();
});
