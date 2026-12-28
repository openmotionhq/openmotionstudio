import { parse } from '@babel/parser';
import type { JSXElement, Program } from '@babel/types';
import type { FilmDeleteTarget } from '../../shared/api';

function children(parent: JSXElement, tag: string): JSXElement[] {
  return parent.children.filter((child): child is JSXElement => child.type === 'JSXElement'
    && child.openingElement.name.type === 'JSXIdentifier' && child.openingElement.name.name === tag);
}

/** Follow the actual default export, not a sample, an unused component or a conditional return. */
function filmRoot(program: Program): JSXElement | null {
  const entry = program.body.find(node => node.type === 'ExportDefaultDeclaration')?.declaration;
  if (!entry || (entry.type !== 'FunctionDeclaration' && entry.type !== 'ArrowFunctionExpression')) return null;
  let root = entry.body;
  if (root.type === 'BlockStatement') {
    const last = root.body.at(-1);
    if (last?.type !== 'ReturnStatement' || !last.argument || root.body.slice(0, -1).some(node => node.type !== 'VariableDeclaration')) return null;
    root = last.argument;
  }
  if (root.type !== 'JSXElement' || root.openingElement.name.type !== 'JSXIdentifier') return null;
  if (root.openingElement.name.name === 'Film') return root;
  if (root.openingElement.name.name !== 'MotionScope') return null;
  const films = children(root, 'Film');
  return films.length === 1 ? films[0]! : null;
}

function literalId(element: JSXElement): string | null {
  let id: string | null = null;
  for (const attribute of element.openingElement.attributes) {
    // A spread can replace the id at runtime. Never evaluate the film to guess what it contains.
    if (attribute.type === 'JSXSpreadAttribute') return null;
    if (attribute.name.name !== 'id') continue;
    if (id !== null) return null;
    const value = attribute.value?.type === 'JSXExpressionContainer' ? attribute.value.expression : attribute.value;
    if (value?.type === 'StringLiteral') id = value.value;
    else if (value?.type === 'TemplateLiteral' && !value.expressions.length) id = value.quasis[0]?.value.cooked ?? null;
    else return null;
  }
  return id;
}

function unique(elements: JSXElement[], id: string): JSXElement | null {
  const matches = elements.filter(element => literalId(element) === id);
  return matches.length === 1 ? matches[0]! : null;
}

/** Delete one direct JSX child. Unlike a code navigation hint, an edit cannot fall back to a similarly named node. */
export function deleteElement(code: string, target: FilmDeleteTarget): string | null {
  let program: Program;
  try {
    program = parse(code, { sourceType: 'module', plugins: ['jsx', 'typescript'] }).program;
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
  const film = filmRoot(program);
  if (!film) return null;
  const scenes = children(film, 'Scene');
  const parent = target.scene === undefined ? (target.kind === 'layer' ? film : null) : unique(scenes, target.scene);
  if (!parent) return null;
  let node: JSXElement | null;
  if (target.kind === 'scene') {
    if (!scenes.some(scene => scene !== parent && literalId(scene))) return null;
    node = parent;
  } else if (target.kind === 'layer') node = unique(children(parent, 'Layer'), target.layer);
  else node = unique(children(parent, 'Line'), target.line);
  if (node?.start == null || node.end == null) return null;

  // Remove indentation and one newline only if the element occupied whole lines. Preserve all other bytes.
  const before = code.slice(0, node.start);
  const after = code.slice(node.end);
  const start = before.lastIndexOf('\n') + 1;
  const newline = /^[\t ]*\r?\n/.exec(after);
  if (newline && /^[\t ]*$/.test(before.slice(start))) return before.slice(0, start) + after.slice(newline[0].length);
  return before + after;
}
