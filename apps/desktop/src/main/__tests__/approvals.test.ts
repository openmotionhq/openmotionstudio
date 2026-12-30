import { describe, expect, it, vi } from 'vitest';
import type { Approval, ApprovalAnswer } from '../../shared/api';
import { forSession, GROK_IMPORT, keeping, NARRATION, NARRATION_LABEL, previewScope } from '../approvals';

const card = (scope?: string): Omit<Approval, 'id'> => ({ title: 'The agent asks', detail: 'x', ...(scope ? { scope } : {}) });

describe('what the person allowed for the session (ADR 0062)', () => {
  it('puts a card until its scope is allowed for the session, then answers once without one', async () => {
    const answers: ApprovalAnswer[] = ['once', 'session'];
    const put = vi.fn(async () => answers.shift() ?? 'deny');
    const allowed = new Set<string>();
    const ask = keeping(allowed, put);
    expect(await ask(card('commands'))).toBe('once');
    expect(allowed.size).toBe(0);
    expect(await ask(card('commands'))).toBe('session');
    expect(await ask(card('commands'))).toBe('once');
    expect(put).toHaveBeenCalledTimes(2);
    expect([...allowed]).toEqual(['commands']);
    // Another scope is its own question.
    expect(await ask(card('outside-edits'))).toBe('deny');
  });

  it('always puts a card that has no scope, and keeps nothing from it', async () => {
    const allowed = new Set<string>();
    const put = vi.fn(async () => 'session' as const);
    const ask = keeping(allowed, put);
    await ask(card());
    await ask(card());
    expect(put).toHaveBeenCalledTimes(2);
    expect(allowed.size).toBe(0);
  });
});

it.each(['download', 'browse'])('allows all %s sites only in the current session and category', async (kind) => {
  const put = vi.fn(async (request: Omit<Approval, 'id'>): Promise<ApprovalAnswer> => request.labels?.all ? 'all' : 'deny');
  const allowed = new Set<string>();
  const ask = keeping(allowed, put);
  expect(await ask(card(kind + ':a.org'))).toBe('session');
  expect(await ask(card(kind + ':b.org'))).toBe('once');
  expect(put).toHaveBeenCalledTimes(1);
  expect(await ask(card())).toBe('deny');
  expect(await ask(card('commands'))).toBe('deny');
  expect(await ask(card(kind === 'browse' ? 'download:a.org' : 'browse:a.org'))).toBe('session');
  allowed.clear();
  expect(await ask(card(kind + ':b.org'))).toBe('session');
});

it('keeps paid narration separate from other tools and resets it with the session', async () => {
  const allowed = new Set<string>();
  const answers: ApprovalAnswer[] = ['once', 'session', 'deny', 'deny'];
  const ask = keeping(allowed, async () => answers.shift() ?? 'deny');
  const narration = { ...card(), ...forSession(NARRATION, NARRATION_LABEL) };
  expect(await ask(narration)).toBe('once');
  expect(await ask(narration)).toBe('session');
  expect(await ask({ ...narration, detail: 'Another batch' })).toBe('once');
  expect(await ask(card('download:a.org'))).toBe('deny');
  allowed.clear();
  expect(await ask(narration)).toBe('deny');
  expect(answers).toHaveLength(0);
});

it('keeps Grok imports and each loopback origin separate from public browsing and downloads', async () => {
  const allowed = new Set(['all-public-sites', 'all-downloads']);
  const ask = keeping(allowed, async () => 'session');
  for (const scope of [GROK_IMPORT, ...['http://localhost:3000', 'https://localhost:3000', 'http://localhost:3001', 'http://127.0.0.1:3000', 'http://[::1]:3000'].map(url => previewScope(new URL(url)))]) {
    expect(await ask(card(scope))).toBe('session');
    expect(await ask(card(scope))).toBe('once');
  }
  expect(await ask(card(previewScope(new URL('http://localhost:3000/page'))))).toBe('once');
  for (const url of ['http://192.168.1.1', 'http://169.254.169.254', 'http://localhost.example.org', 'file:///tmp']) {
    expect(previewScope(new URL(url))).toBeUndefined();
  }
});
