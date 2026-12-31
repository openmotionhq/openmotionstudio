import type { CommandInfo } from './api';
import type { BuiltinCommand } from './builtin-commands';

/** Keep an exact action ahead of aliases and incidental words in descriptions. */
export function matchCommands<T extends CommandInfo>(commands: T[], query: string): T[] {
  const needle = query.trim().toLowerCase();
  const rank = (c: T) => {
    if (c.id === needle) return 0;
    if (c.id.startsWith(needle)) return 1;
    if (c.group?.toLowerCase() === needle || c.groupZh === needle) return 1;
    if (c.keywords.some(word => word.toLowerCase() === needle)) return 2;
    if ([c.id, c.name, c.nameZh, ...c.keywords].some(word => word.toLowerCase().includes(needle))) return 3;
    return [c.description, c.descriptionZh].some(word => word.toLowerCase().includes(needle)) ? 4 : -1;
  };
  return commands.map(command => ({ command, rank: rank(command) })).filter(c => c.rank >= 0)
    .sort((a, b) => a.rank - b.rank).map(c => c.command);
}

/** Keep the source out of the visible text. */
export interface TaskCommand { key: string; version?: string }
export interface ComposerDraft {
  text: string;
  task?: TaskCommand;
  literal?: boolean;
  /** Pasted slash text needs a pick or an explicit plain-text choice. */
  pasted?: boolean;
  /** Composer-only excerpts. The queue and the agent receive the same complete message text. */
  quotes?: { heading: string; text: string }[];
}
export type HomeBrief = ComposerDraft;
export const commandId = (key: string) => key.replace(/^builtin:/, '');
export const builtinTask = (id: string): TaskCommand => ({ key: 'builtin:' + id });
export function commandAvailable(task: TaskCommand, builtins: BuiltinCommand[]) {
  return builtins.some(c => task.key === 'builtin:' + c.id);
}

/** A pasted slash token requires a deliberate pick, even for a known command. */
export function leadingCommand(text: string, builtins: BuiltinCommand[], pasted = false) {
  const input = text.trimStart();
  const token = /^\/([^\s/]*)(?=\s|$)/.exec(input);
  if (!token) return;
  const id = token[1]!;
  const known = builtins.some(c => c.id === id);
  return { id, body: input.slice(token[0].length).trimStart(), task: !pasted && known ? builtinTask(id) : undefined,
    complete: known && input.length > token[0].length };
}
