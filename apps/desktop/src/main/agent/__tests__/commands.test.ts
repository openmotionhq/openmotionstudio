import { expect, it } from 'vitest';
import { commandGuide, creativeGuide } from '../commands';
import { BUILTIN_COMMANDS } from '../../../shared/builtin-commands';
import { matchCommands } from '../../../shared/commands';
import { allowsBuiltinTool, TOOLS } from '../tools';

it('ships all commands without the old installation surface', () => {
  expect(new Set(BUILTIN_COMMANDS.map(c => c.id)).size).toBe(15);
  expect(matchCommands(BUILTIN_COMMANDS, 'remake')[0]?.id).toBe('video-recreate');
  expect(matchCommands(BUILTIN_COMMANDS, '复刻')[0]?.id).toBe('video-recreate');
  expect(TOOLS.some(t => t.name === 'draft_skill')).toBe(false);
  for (const id of ['video-recreate','video-breakdown','motion-extract'] as const) {
    const key = 'builtin:' + id;
    expect(commandGuide(key)).toContain('study_reference');
    expect(commandGuide(key)).toContain('Evidence before selection');
    expect(creativeGuide(key)).toBe('');
    expect(allowsBuiltinTool(id, 'use_reference')).toBe(false);
    expect(allowsBuiltinTool(id, 'export_film')).toBe(false);
  }
  expect(allowsBuiltinTool('video-breakdown','write_file')).toBe(false);
  expect(allowsBuiltinTool('video-recreate','write_file')).toBe(true);
  expect(creativeGuide(undefined)).toContain('<film-creative>');
  for (const id of ['builtin:story-shorts','../video-recreate','story-shorts']) expect(() => commandGuide(id)).toThrow();
});
