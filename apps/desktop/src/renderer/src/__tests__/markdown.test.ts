import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { blocks, Markdown } from '../markdown';

describe('the Markdown an agent writes', () => {
  it('previews local Markdown only in project replies, including escaped parentheses', () => {
    const source = '[查看逐句对时表](narration-zh-full-timing.md) · [试音]\\(./notes/试音 对照.md\\) · [web](https://example.com/guide.md) · [outside](../secret.md) · [hidden](.oms/log.md)';
    const html = renderToStaticMarkup(createElement(Markdown, { source, assets: [] }));
    expect(html.match(/class="reply-document"/g)).toHaveLength(2);
    expect(html).toContain('data-tip="narration-zh-full-timing.md"');
    expect(html).toContain('data-tip="notes/试音 对照.md"');
    expect(html).toContain('href="https://example.com/guide.md"');
    expect(renderToStaticMarkup(createElement(Markdown, { source }))).not.toContain('reply-document');
  });

  it('recognizes encoded project file names and rejects unsafe paths', () => {
    const source = '[Code](./parts/Title.tsx) [Captions]\\(zh.srt\\) [Model](scene.glb) [PDF](my%20file%20(2).pdf) [Font](media/Title.woff2) [CSV](data\\rows.csv) [Bad](%2e%2e/private.txt) [Hidden](.oms/key.json) [Drive](C:/x.txt) [Remote](file:///x.png)';
    const html = renderToStaticMarkup(createElement(Markdown, { source, assets: [] }));
    expect(html.match(/class="reply-document"/g)).toHaveLength(6);
    expect(html).toContain('data-tip="my file (2).pdf"');
    expect(html).toContain('data-tip="data/rows.csv"');
    expect(html).not.toContain('oms-preview:');
  });

  it('uses one audio player with compact table controls and full controls outside', () => {
    const source = '| 试听 | 实际配音时长 | 镜头可用时长 |\n|---|---:|---:|\n| **[星际微操](media/audio/zh-rush-preview.mp3)** | 15.17 秒 | 19.59 秒 |\n\n[完整试听](media/audio/zh-rush-preview.mp3)';
    const html = renderToStaticMarkup(createElement(Markdown, { source, assets: [
      { path: 'media/audio/zh-rush-preview.mp3', kind: 'audio' },
    ] }));
    expect(html.match(/class="audio-player compact"/g)).toHaveLength(1);
    expect(html).toContain('aria-label="Play 星际微操"');
    expect(html).toContain('type="range"');
    expect(html).not.toContain('<audio controls');
    expect(html.match(/class="audio-player standard"/g)).toHaveLength(1);
    expect(html.match(/aria-label="Volume"/g)).toHaveLength(1);
    expect(html.match(/class="audio-seek"/g)).toHaveLength(2);
    expect(html).toContain('19.59 秒');
  });

  it('renders the Skydive audition and image when the project index arrives', () => {
    const source = '**[▶ 试听完整新版旁白（4 分 09 秒）](media/audio/skydive-audition.mp3)**\n\n![封面](./media/cover.png)';
    const render = (assets: Parameters<typeof Markdown>[0]['assets']) =>
      renderToStaticMarkup(createElement(Markdown, { source, assets }));
    expect(render([])).toContain('data-tip="media/audio/skydive-audition.mp3"');
    expect(render([])).not.toContain('oms-preview:');
    const html = render([
      { path: 'media/audio/skydive-audition.mp3', kind: 'audio' },
      { path: 'media/cover.png', kind: 'image' },
    ]);
    expect(html.match(/class="reply-media"/g)).toHaveLength(1);
    expect(html).toContain('class="audio-player standard"');
    expect(html).toContain('oms-preview://film/project/media/audio/skydive-audition.mp3');
    expect(html).toContain('alt="封面"');
    expect(html).not.toContain('](');
  });

  it('plays only indexed media links in replies, including bold links and list items', () => {
    const source = '**[播放片头预览 MP4](media/tiger-v7-A-preview.mp4)**\n\n- [Listen](media/A B.wav)\n- [Missing](media/no.mp4)\n- [Outside](media/../private.mp4)\n- `[Code](media/A B.wav)`';
    const html = renderToStaticMarkup(createElement(Markdown, { source, assets: [
      { path: 'media/tiger-v7-A-preview.mp4', kind: 'clip' }, { path: 'media/A B.wav', kind: 'audio' },
    ] }));
    expect(html).toContain('<video controls');
    expect(html).toContain('oms-preview://film/project/media/tiger-v7-A-preview.mp4');
    expect(html).toContain('class="audio-player standard"');
    expect(html).toContain('media/A%20B.wav');
    expect(html.match(/oms-preview:/g)).toHaveLength(2);
    expect(renderToStaticMarkup(createElement(Markdown, { source }))).not.toContain('oms-preview:');
  });

  it('keeps a list whose items are apart one list, numbered on, each heading on a line above its words', () => {
    // An agent's reply as it was written: items a blank line apart, each a bold heading, a hard break and indented words.
    const reply = [
      '我会优先改这四点：',
      '',
      '1. **先修正旁白与月相的同步**  ',
      '   现在月亮从第 1 秒就开始变化。  ',
      '   建议 0–4.5 秒保持细月牙。',
      '',
      '2. **第二句把视觉主角从标题换成月亮**  ',
      '   第二句开始时，标题缩小并上移。',
      '',
      '3. **让 Night 数字更有进程感**',
      '',
      '4. **最后一秒为下一场做准备**',
      '',
      '另外，`A SHORT EXPLAINER` 比较泛。',
    ].join('\n');
    expect(blocks(reply)).toEqual([
      { kind: 'paragraph', text: '我会优先改这四点：' },
      {
        kind: 'list',
        ordered: true,
        start: 1,
        items: [
          '**先修正旁白与月相的同步**\n现在月亮从第 1 秒就开始变化。\n建议 0–4.5 秒保持细月牙。',
          '**第二句把视觉主角从标题换成月亮**\n第二句开始时，标题缩小并上移。',
          '**让 Night 数字更有进程感**',
          '**最后一秒为下一场做准备**',
        ],
      },
      { kind: 'paragraph', text: '另外，`A SHORT EXPLAINER` 比较泛。' },
    ]);
  });

  it('counts an ordered list from its first number, and ends a list where the other kind begins', () => {
    expect(blocks('3. Third\n4. Fourth\n\n- A point')).toEqual([
      { kind: 'list', ordered: true, start: 3, items: ['Third', 'Fourth'] },
      { kind: 'list', ordered: false, start: 1, items: ['A point'] },
    ]);
  });

  it('joins a paragraph’s lines with a space, and breaks it only where a line ends in two spaces or a backslash', () => {
    expect(blocks('One\ntwo  \nthree\\\nfour')).toEqual([{ kind: 'paragraph', text: 'One two\nthree\nfour' }]);
  });

  it('draws a table under the paragraph it follows: headings, alignments and rows, a pipe in code or escaped kept in its cell', () => {
    const reply = [
      'For example:',
      '| City | Narrative motif | Opening |',
      '|---|:---:|--:|',
      '| 北京 | A pigeon | Taking flight at dawn |',
      '| 重庆 | `a | b` | A \\| B | dropped |',
      '| 成都 |',
      '',
      'This gives the series a shared identity.',
    ].join('\n');
    expect(blocks(reply)).toEqual([
      { kind: 'paragraph', text: 'For example:' },
      {
        kind: 'table',
        align: [undefined, 'center', 'right'],
        head: ['City', 'Narrative motif', 'Opening'],
        rows: [
          ['北京', 'A pigeon', 'Taking flight at dawn'],
          ['重庆', '`a | b`', 'A | B'],
          ['成都', '', ''],
        ],
      },
      { kind: 'paragraph', text: 'This gives the series a shared identity.' },
    ]);
  });

  it('leaves lines with a pipe as text when no row of dashes with as many cells follows the first', () => {
    expect(blocks('a | b\nc | d')).toEqual([{ kind: 'paragraph', text: 'a | b c | d' }]);
    expect(blocks('a | b\n|---|---|---|')).toEqual([{ kind: 'paragraph', text: 'a | b |---|---|---|' }]);
  });
});
