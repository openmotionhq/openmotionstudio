// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { AudioPlayer } from '../audio-player';

it('switches between compact and standard replies only in the same conversation', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.createElement('div');
  const root = createRoot(host);
  const playing = new Set<HTMLMediaElement>();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async function (this: HTMLMediaElement) {
    playing.add(this);
  });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) {
    playing.delete(this);
  });
  vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockImplementation(function (this: HTMLMediaElement) {
    return !playing.has(this);
  });
  try {
    act(() => root.render(<>
      <div data-audio-group="">
        <div className="markdown"><AudioPlayer compact label="Sample" src="sample.mp3" /></div>
        <div className="markdown"><AudioPlayer label="Full" src="full.mp3" /></div>
      </div>
      <div data-audio-group=""><AudioPlayer label="Other" src="other.mp3" /></div>
    </>));
    const buttons = host.querySelectorAll<HTMLButtonElement>('.audio-toggle');
    const audio = host.querySelectorAll('audio');
    const play = (i: number) => act(() => buttons[i]!.click());
    play(2);
    play(0);
    play(1);
    expect([...playing]).toEqual([audio[2], audio[1]]);
    play(0);
    expect([...playing]).toEqual([audio[2], audio[0]]);
  } finally {
    act(() => root.unmount());
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
  expect(playing.size).toBe(0);
});
