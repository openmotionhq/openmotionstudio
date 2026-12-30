import { expect, it, vi } from 'vitest';
import { commandGuide } from '../commands';
import { BUILTIN_COMMANDS } from '../../../shared/builtin-commands';
import { matchCommands } from '../../../shared/commands';
import { creativeReader } from '../creative';
import { allowsBuiltinTool, runTool, type ToolContext, TOOLS } from '../tools';

it('ships all commands without the old installation surface', () => {
  expect(new Set(BUILTIN_COMMANDS.map(c => c.id)).size).toBe(15);
  expect(matchCommands(BUILTIN_COMMANDS, 'remake')[0]?.id).toBe('video-recreate');
  expect(matchCommands(BUILTIN_COMMANDS, '复刻')[0]?.id).toBe('video-recreate');
  expect(TOOLS.some(t => t.name === 'draft_skill')).toBe(false);
  for (const id of ['video-recreate','video-breakdown','motion-extract'] as const) {
    const key = 'builtin:' + id;
    expect(commandGuide(key)).toContain('study_reference');
    expect(commandGuide(key)).toContain('Evidence before selection');
    expect(allowsBuiltinTool(id, 'use_reference')).toBe(false);
    expect(allowsBuiltinTool(id, 'export_film')).toBe(false);
  }
  expect(allowsBuiltinTool('video-breakdown','write_file')).toBe(false);
  expect(allowsBuiltinTool('video-recreate','write_file')).toBe(true);
  for (const id of ['builtin:story-shorts','../video-recreate','story-shorts']) expect(() => commandGuide(id)).toThrow();
});

it('accepts only an active creative read and never grants it inside a command', async () => {
  const load = vi.fn(() => '# Film Creative\nOriginal plan');
  const reader = creativeReader(load);
  const ctx = { readCreative: reader.read } as ToolContext;
  const read = (input: unknown) => runTool('read_guide', input, ctx);
  const valid = { id: 'creative' };
  expect((await runTool('read_guide', valid, {} as ToolContext)).ok).toBe(false);
  for (const bad of [null, [], {}, 'creative', { id: '../creative' }, { id: 'https://example.com' }, { ...valid, path: 'film.md' }])
    expect((await read(bad)).ok).toBe(false);
  expect(load).not.toHaveBeenCalled();
  const results = await Promise.all([read(valid), read(valid)]);
  expect(results[0].content).toContain('Original plan');
  expect(results[1].content).toContain('Already read');
  for (const { id } of BUILTIN_COMMANDS) {
    ctx.builtinId = () => id;
    expect((await read(valid)).ok).toBe(false);
  }
  expect(load).toHaveBeenCalledTimes(1);
});

it('keeps failures retryable, with independent readers per turn', () => {
  const load = vi.fn(() => '# Film Creative\nPlan').mockReturnValueOnce('').mockReturnValueOnce('broken');
  const first = creativeReader(load);
  expect(first.read).toThrow();
  expect(first.read).toThrow();
  expect(first.read()).toContain('Plan');
  expect(creativeReader(load).read()).toContain('Plan');
  expect(first.read()).not.toContain('Plan');
});
