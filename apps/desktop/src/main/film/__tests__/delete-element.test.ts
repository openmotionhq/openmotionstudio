import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { deleteElement } from '../delete-element';

const film = (body: string) => `export default function Main() { return <Film>${body}</Film>; }`;
const first = { kind: 'scene', scene: 'first' } as const;
const title = { kind: 'layer', scene: 'first', layer: 'title' } as const;

it('removes exactly one complete scene without reprinting its neighbours, comments, or CRLFs', () => {
  const before = `const example: string = '<Scene id="first" />';\r\nexport default () => <Film>\r\n`;
  const after = `  {/* <Scene id="first" /> */}\r\n  <Scene id="last" />\r\n</Film>`;
  const scene = '  <Scene id="first" duration={x > 0 ? x : 2}>\r\n    <Line id="l">Hello</Line>\r\n  </Scene>\r\n';
  expect(deleteElement(before + scene + after, first)).toBe(before + after);
});

it('scopes layers to their scene or to the film, and removes only the requested line', () => {
  const global = '<Layer id="title" />';
  const layer = '<Layer id={"title"}><div>{"</Layer>"}</div></Layer>';
  const line = '<Line id={`welcome`}>你好 👋</Line>';
  const body = `${global}<Scene id="first">${line}${layer}</Scene><Scene id="last">${global}</Scene>`;
  expect(deleteElement(film(body), title)).toBe(film(body.replace(layer, '')));
  expect(deleteElement(film(body), { kind: 'layer', layer: 'title' })).toBe(film(body.slice(global.length)));
  expect(deleteElement(film(body), { kind: 'line', scene: 'first', line: 'welcome' })).toBe(film(body.replace(line, '')));
  expect(deleteElement(film(body), { kind: 'line', scene: 'last', line: 'welcome' })).toBeNull();
});

it('leaves a final scene in place even if other scenes might be generated', () => {
  for (const sibling of ['', '<Scene id={next} />', '{list.map(id => <Scene id={id} />)}', '<Scene id="first" />']) {
    expect(deleteElement(film(`<Scene id="first" />${sibling}`), first)).toBeNull();
  }
});

it('does not edit generated, indirect, ambiguous or malformed JSX', () => {
  for (const body of [
    '<Layer id="title"/><Scene id="first"/>',
    '<Scene id="first"><Layer id="title"/><Layer id="title"/></Scene>',
    '<Scene id="first"><Layer id="title" {...other}/></Scene>',
    '<Scene id="first"><Layer id={`title${i}`}/></Scene>',
    '<Scene id="first">{items.map(item => <Layer id="title"/>)}</Scene>',
    '<Scene id="first"><Custom><Layer id="title"/></Custom></Scene>',
    '<Scene id="first"><Layer id="title"/></Layer>',
  ]) expect(deleteElement(film(body), title)).toBeNull();
  expect(deleteElement('const sample = <Film><Scene id="first"><Layer id="title"/></Scene></Film>; export default Other;', title)).toBeNull();
});

it('edits a static layer in the explainer without changing its generated scenes', () => {
  const code = readFileSync(new URL('../../../../resources/playbooks/explainer/files/film.tsx', import.meta.url), 'utf8');
  const result = deleteElement(code, { kind: 'layer', layer: 'sky-title', scene: 'sky' });
  expect(result).toContain('DROP_SCENES.map');
  expect(result).not.toContain('<Layer id="sky-title"');
  expect(deleteElement(code, { kind: 'scene', scene: 'bend' })).toBeNull();
});
