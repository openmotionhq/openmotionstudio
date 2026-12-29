import { useEffect, useState, type ChangeEvent, type KeyboardEvent, type RefObject } from 'react';
import { X } from 'lucide-react';
import type { Reference, SkillCommand } from '../../shared/api';
import type { FilmInfo } from '../../shared/preview';
import { BUILTIN_COMMANDS } from '../../shared/builtin-commands';
import { commandAvailable, commandId, leadingCommand, type ComposerDraft } from '../../shared/skill-commands';
import { SystemMessage, usePreferences } from './preferences';
import { useSkillLibrary } from './skill-panel';
import { type Pickable, ReferencePicker, insertReference, matchPicks, mentionAt, pickables, skillPicks, slashPicks, useProjectFiles } from './reference-picker';
import { reason } from './reason';

/** Home and the editor share command selection. Only an open project supplies @ references. */
export function useComposerSkills(composer: RefObject<HTMLTextAreaElement | null>, initial: ComposerDraft,
  linkedPlaybook = false, film: FilmInfo | null = null, onReference?: (ref: Reference) => boolean) {
  const { t: tr, chinese } = usePreferences();
  const [entry, setEntry] = useState(initial);
  const { text: draft, quotes } = entry;
  const [commandError, setCommandError] = useState<string | null>(null);
  const builtins = BUILTIN_COMMANDS.filter(c => !c.requiresPlaybook || linkedPlaybook);
  const [commands, setCommands] = useState<SkillCommand[] | null>(null);
  useEffect(() => {
    let revision = 0;
    const read = async () => {
      const request = ++revision;
      try {
        const next = await window.studio.skillCommands();
        if (request === revision) { setCommands(next); setCommandError(null); }
      } catch (error) {
        if (request !== revision) return;
        setCommands([]);
        setCommandError(reason(error));
      }
    };
    void read();
    const stop = window.studio.onSettingsChanged(() => void read());
    return () => { revision++; stop(); };
  }, []);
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
  /** The skills the conversation names (ADR 0065): the chips, sent with every message; and those the Studio holds as named. */
  const [chips, setChips] = useState<string[]>([]);
  const library = useSkillLibrary();
  const matches = !mention
    ? []
    : mention.sign === '/'
      ? slashPicks(entry.task ? [] : builtins, entry.task ? [] : commands ?? [],
          chips.length >= 3 ? [] : skillPicks(library.skills ?? [], chips), mention.query, chinese, mention.domain?.name)
      : matchPicks(pickables(film, files.assets, files.motions, files.references), mention.query);
  function typedCommand(text: string, literal?: boolean, pasted?: boolean) {
    if (entry.task || literal || !text.trimStart().startsWith('/')) return;
    return leadingCommand(text, builtins, commands ?? [], (library.skills ?? []).map(s => s.name), pasted);
  }
  const typed = typedCommand(draft, entry.literal, entry.pasted);
  const selection: ComposerDraft = typed?.task
    ? { task: typed.task, text: '/' + typed.id + ' ' + typed.body, quotes } : entry;
  const needsPlaybook = (id: string) => !linkedPlaybook && BUILTIN_COMMANDS.some(c => c.id === id && c.requiresPlaybook);
  const changed = tr('This command changed or is unavailable. Select a command again.');
  const noPlaybook = tr('This command needs a project made from a playbook.');
  const problem = entry.task && commands && !commandAvailable(entry.task, builtins, commands)
    ? taskId && needsPlaybook(taskId) ? noPlaybook : changed
    : typed?.ambiguous ? tr('Choose the source of this command from the list.')
    : typed && needsPlaybook(typed.id) ? noPlaybook : null;
  const pending = typed && !typed.task;
  const waiting = (!!typed || !!entry.task) && !commands || (!!typed || !!chips.length) && !library.skills;
  const blocked = !!problem || !!pending || waiting || chips.some(name => !!chipProblem(name));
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
    if ('task' in chosen) setEntry({ quotes, text: '/' + chosen.skill + ' ' + rest, task: chosen.task });
    else {
      setEntry({ ...entry, text: prefix + rest });
      setChips(current => current.includes(chosen.skill) || current.length >= 3 ? current : [...current, chosen.skill]);
    }
    setMention(null);
    composer.current?.focus();
  }
  /** Why a chip's skill cannot be sent: not among the person's skills any more, or broken. */
  function chipProblem(name: string): string | null {
    if (!library.skills) return null;
    const found = library.skills.find((s) => s.name === name);
    return !found ? tr('Not among your skills any more.') : found.broken ?? null;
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
    if (parsed && !parsed.task && (pasted || parsed.ambiguous || (!next && /^\/[^\s]+\s/.test(value)))) {
      next = { start: value.length - value.trimStart().length, query: parsed.id, sign: '/' };
    }
    if (commands && library.skills && parsed?.complete && parsed.task && !needsPlaybook(parsed.id)) {
      setEntry({ quotes, text: `/${parsed.id} ${parsed.body}`, task: parsed.task });
      next = null;
    } else setEntry({ quotes, text: prefix + value, task: entry.task, literal, pasted: pastedToken });
    setMention(next);
    setPickAt(parsed?.ambiguous || pastedToken ? -1 : 0);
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
  const skillChips = <>
      {chips.length > 0 && (
        // The skills the conversation names (ADR 0065): sent with every message until removed here.
        <ul className="skill-chips" aria-label={tr('Skills this conversation names')}>
          {chips.map((name) => {
            const problem = chipProblem(name);
            const description = library.skills?.find((s) => s.name === name)?.description;
            return (
              <li key={name} className={problem ? 'skill-chip broken' : 'skill-chip'} data-skill={name} title={problem ? undefined : description}>
                <span className="mono">/{name}</span>
                {problem && <small><SystemMessage text={problem} error /></small>}
                <button type="button" aria-label={tr('Stop using {0}', { 0: name })} onClick={() => setChips((current) => current.filter((n) => n !== name))}>
                  <X size={12} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
  </>;
  const picker = <>
        {taskId && <button type="button" className="command-chip" onClick={() => {
          setEntry({ quotes, text: body, literal: body.startsWith('/') });
          composer.current?.focus();
        }} aria-label={tr('Remove command {0}', { 0: taskId })}>/{taskId} <X size={12} /></button>}
        {pending && (!mention || typed.complete || entry.pasted || typed.ambiguous) && <div className="slash-choice">
          <button type="button" className="chip" onClick={() => {
            setMention({ start: draft.length - draft.trimStart().length, query: typed.id, sign: '/' });
            setPickAt(-1);
            composer.current?.focus();
          }}>{tr('Commands and skills')}</button>
          <button type="button" className="chip" onClick={() => {
            setEntry({ ...entry, literal: true, pasted: false });
            setMention(null);
            composer.current?.focus();
          }}>{tr('Use as plain text')}</button>
        </div>}
        {commandError && <p role="status" className="note">{commandError}</p>}
        {problem && <p role="status" className="note">{problem}</p>}
        {mention && (
          <ReferencePicker
            matches={matches}
            active={Math.min(pickAt, matches.length - 1)}
            loading={mention.sign === '@' ? files.loading : !library.skills && !library.error}
            error={mention.sign === '@' ? files.error : library.error}
            onPick={pick}
            onHover={setPickAt}
            {...(mention.sign === '/'
              ? {
                  label: tr('Commands and skills'),
                  back: mention.domain ? { label: mention.domain.label, click: backToGroups } : undefined,
                  empty: needsPlaybook(mention.query) ? noPlaybook : chips.length >= 3 ? tr('At most three skills at once.') : tr('Nothing here by that name.'),
                }
              : {})}
          />
        )}
  </>;
  return { entry, setEntry, body, prefix, chips, setChips, commands, builtins, changed, noPlaybook,
    mention, setMention, setPickAt, files, typed, selection, blocked, skillChips, picker, change, handleKey };
}
