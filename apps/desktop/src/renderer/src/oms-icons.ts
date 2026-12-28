import { createLucideIcon } from 'lucide-react';

// Same 24-unit frame and perforations as Film, with room for the action at bottom right.
function filmAction(name: string, action: string) {
  return createLucideIcon(name, [
    ['path', { key: 'film', d: 'M10 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6M7 3v18M3 7.5h4M3 12h9M3 16.5h4M17 3v8M17 7.5h4' }],
    ['path', { key: 'action', d: action }],
  ]);
}

export const FilmOpen = filmAction('FilmOpen', 'M14 21l7-7m-6 0h6v6');
export const FilmPlus = filmAction('FilmPlus', 'M13 18h9m-4.5-4.5v9');
export const FilmImport = filmAction('FilmImport', 'M22 18h-9m4-4-4 4 4 4');
export const FilmPen = filmAction('FilmPen', 'M13 22l.6-3.1 6-6a1.2 1.2 0 0 1 1.7 0l.8.8a1.2 1.2 0 0 1 0 1.7l-6 6z');

// Inherit Lucide's stroke width on the frame only.
export const OmsMotion = createLucideIcon('OmsMotion', [
  ['rect', { key: 'frame', x: 2, y: 2, width: 20, height: 20, rx: 5, fill: 'none' }],
  ['circle', { key: 'trail', cx: 8, cy: 14.5, r: 2.75, fill: 'currentColor', fillOpacity: 0.4, stroke: 'none' }],
  ['circle', { key: 'dot', cx: 14.5, cy: 10.5, r: 4.5, fill: 'currentColor', stroke: 'none' }],
]);

export const OmsPlaybook = createLucideIcon('OmsPlaybook', [
  ['path', { key: 'scroll', d: 'M6 3h13a3 3 0 0 1 3 3v2h-5M7 21h10V6a3 3 0 0 1 3-3M6 3a3 3 0 0 0-3 3v11h10a4 4 0 0 0 4 4M7 21a4 4 0 0 1-4-4' }],
  ['path', { key: 'lines', d: 'M7 8h6m-6 4h4' }],
]);

// Leave the lower right open for the action, matching the film icons.
function playbookAction(name: string, action: string) {
  return createLucideIcon(name, [
    ['path', { key: 'scroll', d: 'M6 3h13a3 3 0 0 1 3 3v2h-5M17 11V6a3 3 0 0 1 3-3M6 3a3 3 0 0 0-3 3v11a4 4 0 0 0 4 4h5M3 17h7a5 5 0 0 0 2 4' }],
    ['path', { key: 'lines', d: 'M7 8h6m-6 4h4' }],
    ['path', { key: 'action', d: action }],
  ]);
}

export const OmsPlaybookPlus = playbookAction('OmsPlaybookPlus', 'M14 18h8m-4-4v8');
export const OmsPlaybookCheck = playbookAction('OmsPlaybookCheck', 'M13.5 18l3 3 6-7');
