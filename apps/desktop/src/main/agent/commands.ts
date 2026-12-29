import { filmCreative } from '../film/film';
import { BUILTIN_COMMANDS } from '../../shared/builtin-commands';
import { builtinGuide } from './builtin-guides';

/** Accept only commands shipped with this version. */
export function selectedBuiltin(selection: unknown) {
  if (typeof selection !== 'string' || !selection.startsWith('builtin:')) return undefined;
  const action = BUILTIN_COMMANDS.find(c => 'builtin:' + c.id === selection);
  if (!action) throw new Error('Unknown Studio command.');
  return action;
}

export function creativeGuide(id: unknown): string {
  if (selectedBuiltin(id)) return '';
  return '<film-creative>\nFor this turn only. Follow the linked playbook where it specifies a method.\n' + filmCreative() + '\n</film-creative>';
}

/** Only explicit composer metadata can activate a command. Never parse references or model output. */
export function commandGuide(id: unknown): string {
  if (id === undefined) return '';
  const action = selectedBuiltin(id);
  if (action) return `Studio activates /${action.id} for this task only. Follow the Film safety rules. Do not call read_command again for this action.\n${builtinGuide(action.id)}`;
  throw new Error('Unknown Studio command.');
}
