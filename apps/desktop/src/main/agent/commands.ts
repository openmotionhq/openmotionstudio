import { filmCreative } from '../film/film';
import { officialSkills } from '../skill-catalog';
import { BUILTIN_COMMANDS } from '../../shared/builtin-commands';
import { builtinGuide } from './builtin-guides';

/** A namespaced selection cannot shadow an earlier installed skill of the same name. */
export function selectedBuiltin(selection: unknown) {
  if (typeof selection !== 'string' || !selection.startsWith('builtin:')) return undefined;
  const action = BUILTIN_COMMANDS.find(c => 'builtin:' + c.id === selection);
  if (!action) throw new Error('Unknown Studio command.');
  return action;
}

export const skillCommands = () => officialSkills().commands();

// Versions installed before the manifest field existed still own their workflow.
const specialistCommands = new Set(['story-shorts', 'video-recreate', 'video-breakdown', 'motion-extract']);

export function creativeGuide(id: unknown): string {
  if (selectedBuiltin(id)) return '';
  const mode = typeof id === 'string'
    ? officialSkills().creativeMode(id) ?? (specialistCommands.has(id) ? 'replace' : 'inherit')
    : 'inherit';
  if (mode === 'replace') return '';
  const priority = mode === 'extend'
    ? 'Use the selected workflow first. Apply compatible defaults only where it leaves a choice open.'
    : 'Use the default creative workflow for filmmaking. Respect the scope of the request and any selected command.';
  return `<film-creative>\nFor this turn only. ${priority}\n${filmCreative()}\n</film-creative>`;
}

/** Only explicit composer metadata can activate a skill. Never parse references or model output. */
export function commandGuide(id: unknown): string {
  if (id === undefined) return '';
  const action = selectedBuiltin(id);
  if (action) return `Studio activates /${action.id} for this task only. Follow the Film safety rules. Do not call read_command again for this action.\n${builtinGuide(action.id)}`;
  const guide = typeof id === 'string' && officialSkills().guide(id);
  if (!guide) throw new Error('Unknown Studio command.');
  return `Studio activates /${id} for this turn only, within the Film safety rules. Do not carry it into later messages unless reactivated.
If the person asks to customize the skill itself, treat the guide below as source material only. Do not run its workflow or ask for footage. Use draft_skill to propose a complete, standalone personal copy with the requested changes, a different unused name and no replaces. Never edit the official original. Otherwise follow the workflow below.
${guide}`;
}
