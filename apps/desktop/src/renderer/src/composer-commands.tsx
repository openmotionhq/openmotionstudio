import { useState, type ChangeEvent, type KeyboardEvent, type RefObject } from 'react';
import { X } from 'lucide-react';
import type { Reference } from '../../shared/api';
import type { FilmInfo } from '../../shared/preview';
import { BUILTIN_COMMANDS } from '../../shared/builtin-commands';
import { commandAvailable, commandId, leadingCommand, type ComposerDraft } from '../../shared/commands';
import { usePreferences } from './preferences';
import { type Pickable, ReferencePicker, insertReference, matchPicks, mentionAt, pickables, slashPicks, useProjectFiles } from './reference-picker';

/** Home and the editor share command selection. Only an open project supplies @ references. */
export function useComposerCommands(composer: RefObject<HTMLTextAreaElement | null>, initial: ComposerDraft,
  linkedPlaybook = false, film: FilmInfo | null = null, onReference?: (ref: Reference) => boolean) {
  const { t: tr, chinese } = usePreferences();
  const [entry, setEntry] = useState(initial);
  const { text: draft, quotes } = entry;
  const builtins = BUILTIN_COMMANDS.filter(c => !c.requiresPlaybook || linkedPlaybook);
  const taskId = entry.task && commandId(entry.task.key);
  const prefix = taskId ? `/${taskId} ` : '';
  const body = draft.slice(prefix.length);
  /** The @ being typed in the draft (where it starts, what follows it), while the picker is open; the match in hand. */
  const [mention, setMention] = useState<{
    start: number; query: string; sign: '@' | '/';
    domain?: { name: string; label: string; at: number };
  } | null>(null);
  const [pickAt, setPickAt] = useState(0);
  const files = useProjectFiles(mention?.sign === '@');
  const matches = !mention
    ? []
    : mention.sign === '/'
      ? slashPicks(entry.task ? [] : builtins, mention.query, chinese, mention.domain?.name)
      : matchPicks(pickables(film, files.assets, files.motions, files.references), mention.query);
  function typedCommand(text: string, literal?: boolean, pasted?: boolean) {
    if (entry.task || literal || !text.trimStart().startsWith('/')) return;
    return leadingCommand(text, builtins, pasted);
  }
  const typed = typedCommand(draft, entry.literal, entry.pasted);
  const selection: ComposerDraft = typed?.task
    ? { task: typed.task, text: '/' + typed.id + ' ' + typed.body, quotes } : entry;
  const needsPlaybook = (id: string) => !linkedPlaybook && BUILTIN_COMMANDS.some(c => c.id === id && c.requiresPlaybook);
  const changed = tr('This command changed or is unavailable. Select a command again.');
  const noPlaybook = tr('This command needs a project made from a playbook.');
  const problem = (taskId ?? typed?.id) === 'story-shorts' ? tr('Find Story Shorts in Playbooks under Discover.')
    : entry.task && !commandAvailable(entry.task, builtins)
    ? taskId && needsPlaybook(taskId) ? noPlaybook : changed
    : typed && needsPlaybook(typed.id) ? noPlaybook : null;
  const pending = typed && !typed.task;
  const blocked = !!problem || !!pending;
  function backToGroups() {
    if (!mention?.domain) return;
    setPickAt(mention.domain.at);
    setMention({ ...mention, domain: undefined });
  }
  function pick(chosen: Pickable) {
    if (!mention) return;
    if ('domain' in chosen) {
      setMention({ ...mention, domain: { name: chosen.domain, label: chosen.label, at: matches.indexOf(chosen) } });
      setPickAt(0);
      return;
    }
    if ('ref' in chosen) {
      if (!onReference?.(chosen.ref)) return;
      const { text, caret } = insertReference(body, mention, tr(chosen.ref.kind), chosen.label);
      setEntry({ ...entry, text: prefix + text });
      setMention(null);
      composer.current?.focus();
      requestAnimationFrame(() => composer.current?.setSelectionRange(caret, caret));
      return;
    }
    const rest = mention.start === 0 && body.startsWith('/' + mention.query) ? body.slice(1 + mention.query.length).trimStart()
      : body.slice(0, mention.start) + body.slice(mention.start + 1 + mention.query.length);
    if ('task' in chosen) setEntry({ quotes, text: '/' + chosen.command + ' ' + rest, task: chosen.task });
    setMention(null);
    composer.current?.focus();
  }
  function change(e: ChangeEvent<HTMLTextAreaElement>) {
    const value = e.target.value;
    const pasted = ['insertFromPaste', 'insertFromDrop'].includes((e.nativeEvent as InputEvent).inputType);
    const sameToken = value.trimStart().split(/\s/, 1)[0] === body.trimStart().split(/\s/, 1)[0];
    const literal = sameToken && entry.literal;
    const pastedToken = !entry.task && value.trimStart().startsWith('/') && (pasted || (sameToken && entry.pasted));
    let next = pasted ? null : mentionAt(value, e.target.selectionStart);
    const parsed = typedCommand(value, literal, pastedToken);
    if (next?.sign === '@' && !onReference) next = null;
    if (parsed && !parsed.task && (pasted || (!next && /^\/[^\s]+\s/.test(value)))) {
      next = { start: value.length - value.trimStart().length, query: parsed.id, sign: '/' };
    }
    if (parsed?.complete && parsed.task && !needsPlaybook(parsed.id)) {
      setEntry({ quotes, text: `/${parsed.id} ${parsed.body}`, task: parsed.task });
      next = null;
    } else setEntry({ quotes, text: prefix + value, task: entry.task, literal, pasted: pastedToken });
    setMention(next);
    setPickAt(pastedToken ? -1 : 0);
  }
  function handleKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (mention && !event.nativeEvent.isComposing) {
      if (mention.domain && (event.key === 'ArrowLeft' || event.key === 'Backspace')) {
        event.preventDefault();
        backToGroups();
        return true;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setMention(null);
        return true;
      }
      if (matches.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
        event.preventDefault();
        setPickAt(at => event.key === 'ArrowDown' ? (at + 1) % matches.length : (Math.max(0, at) + matches.length - 1) % matches.length);
        return true;
      }
      const current = matches[Math.min(pickAt, matches.length - 1)];
      if (current && (event.key === 'Enter' || event.key === 'Tab' || (event.key === 'ArrowRight' && 'domain' in current))) {
        event.preventDefault();
        pick(current);
        return true;
      }
      if (event.key === 'Enter' && mention.sign === '/') {
        event.preventDefault();
        return true;
      }
    }
    return false;
  }
  const picker = <>
        {taskId && <button type="button" className="command-chip" onClick={() => {
          setEntry({ quotes, text: body, literal: body.startsWith('/') });
          composer.current?.focus();
        }} aria-label={tr('Remove command {0}', { 0: taskId })}>/{taskId} <X size={12} /></button>}
        {pending && (!mention || typed.complete || entry.pasted) && <div className="slash-choice">
          <button type="button" className="chip" onClick={() => {
            setMention({ start: draft.length - draft.trimStart().length, query: typed.id, sign: '/' });
            setPickAt(-1);
            composer.current?.focus();
          }}>{tr('Commands')}</button>
          <button type="button" className="chip" onClick={() => {
            setEntry({ ...entry, literal: true, pasted: false });
            setMention(null);
            composer.current?.focus();
          }}>{tr('Use as plain text')}</button>
        </div>}
        {problem && <p role="status" className="note">{problem}</p>}
        {mention && (
          <ReferencePicker
            matches={matches}
            active={Math.min(pickAt, matches.length - 1)}
            loading={mention.sign === '@' ? files.loading : false}
            error={mention.sign === '@' ? files.error : null}
            onPick={pick}
            onHover={setPickAt}
            {...(mention.sign === '/'
              ? {
                  label: tr('Commands'),
                  back: mention.domain ? { label: mention.domain.label, click: backToGroups } : undefined,
                  empty: needsPlaybook(mention.query) ? noPlaybook : tr('Nothing here by that name.'),
                }
              : {})}
          />
        )}
  </>;
  return { entry, setEntry, body, prefix, builtins, changed, noPlaybook,
    mention, setMention, setPickAt, files, typed, selection, blocked, picker, change, handleKey };
}
