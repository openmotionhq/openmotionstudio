// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { TILE, ZOOM, editorShortcut, retimeMark, scrollToKeep, stripOf, zoomBy } from '../timeline';

it('moves draft marks in frames and trims either edge without crossing or losing the note', () => {
  const point = { t: 2, box: { x: 0, y: 0, w: 1, h: 1 }, element: null, note: 'Pause here' };
  const span = { ...point, end: 5 };
  expect(retimeMark(point, 'move', 0.23, 10, 10)).toEqual({ ...point, t: 2.2 });
  expect(retimeMark(point, 'move', 12, 10, 10).t).toBe(9.9);
  expect(retimeMark(span, 'move', -5, 10, 10)).toEqual({ ...span, t: 0, end: 3 });
  expect(retimeMark(span, 'move', 8, 10, 10)).toEqual({ ...span, t: 7, end: 10 });
  expect(retimeMark(span, 'start', 8, 10, 10)).toEqual({ ...span, t: 4.7 });
  expect(retimeMark(span, 'end', -6, 10, 10)).toEqual({ ...span, end: 2.3 });
});

it('keeps player keys after scrubbing, but leaves fields, other sliders and dialogs alone', () => {
  const probe = (html: string, key = ' ', options: KeyboardEventInit = {}) => {
    document.body.innerHTML = html;
    const target = document.body.firstElementChild as HTMLElement;
    target.focus();
    const event = new KeyboardEvent('keydown', { key, bubbles: true, ...options });
    document.activeElement!.dispatchEvent(event);
    return editorShortcut(event);
  };
  const seek = '<input type="range" class="timeline-seek">';
  for (const key of [' ', 'k', 'ArrowLeft', 'ArrowDown', 'Home', 'End', '+']) expect(probe(seek, key)).toBe(true);
  expect(probe(seek, ' ', { isComposing: true })).toBe(false);
  expect(probe(seek, 'k', { ctrlKey: true })).toBe(false);
  for (const field of ['<input>', '<textarea></textarea>', '<select></select>', '<input type="range">', seek + '<dialog open></dialog>']) expect(probe(field)).toBe(false);
  document.body.replaceChildren();
});

it('fills a scene’s strip with as many frames as fit, each the nearest in time', () => {
  const frames = ['a', 'b', 'c', 'd', 'e', 'f'];
  expect(stripOf(frames, TILE * 6)).toEqual(frames);
  expect(stripOf(frames, TILE * 3)).toEqual(['b', 'd', 'f']);
  expect(stripOf(frames, TILE * 12)).toEqual(['a', 'a', 'b', 'b', 'c', 'c', 'd', 'd', 'e', 'e', 'f', 'f']);
  expect(stripOf(frames, 10)).toEqual(['d']);
  expect(stripOf([], 400)).toEqual([]);
});

it('keeps the zoom between the whole film and its limit', () => {
  expect(zoomBy(1, 0.5)).toBe(ZOOM.min);
  expect(zoomBy(30, 2)).toBe(ZOOM.max);
  expect(zoomBy(2, 1.25)).toBe(2.5);
});

it('keeps the moment under the pointer where it is when zooming', () => {
  // A 1000 px view at 2× scrolled 300 px: the pointer 200 px in is at 500 px of a 2000 px grid, a quarter in.
  const scroll = scrollToKeep(300, 200, 1000, 2, 4);
  expect((scroll + 200) / 4000).toBeCloseTo(0.25);
  // Zooming out to the whole film scrolls back to the start.
  expect(scrollToKeep(300, 200, 1000, 2, 1)).toBe(50);
  expect(scrollToKeep(0, 900, 1000, 2, 1)).toBe(0);
});
