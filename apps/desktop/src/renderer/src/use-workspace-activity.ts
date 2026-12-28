import { useEffect, useMemo, useState } from 'react';
import type { BrowserState } from '../../shared/api';
import { usePreferences } from './preferences';
import type { Workspace } from './workspace-nav';

type Progress = { done: number; of: number };

export function useWorkspaceActivity() {
  const { t } = usePreferences();
  const [browser, setBrowser] = useState<BrowserState>();
  const [phase, setPhase] = useState<'busy' | 'idle' | 'failed' | 'done'>();
  const [tools, setTools] = useState<string[]>([]);
  const [voice, setVoice] = useState<Progress>();

  useEffect(() => {
    // A live event takes precedence over a slower initial snapshot.
    let pending = true;
    const offBrowser = window.studio.onBrowserState(state => {
      pending = false;
      setBrowser(state);
    });
    window.studio.browserState().then(state => {
      if (pending) setBrowser(state);
    }, error => { if (pending) console.error(error); });

    const active = new Map<string, string>();
    // The driver returns to the person between calls, even within one turn.
    const calls = new Set<string>();
    let lastOk: boolean | undefined;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    const offAgent = window.studio.onAgentEvent(event => {
      if (event.type === 'tool' && event.name.startsWith('browse_')) {
        clearTimeout(expiry);
        calls.add(event.id);
        setPhase('busy');
      } else if (event.type === 'tool-result' && calls.delete(event.id)) {
        lastOk = event.ok;
        if (!calls.size) setPhase(event.ok ? 'idle' : 'failed');
      } else if (event.type === 'end' && (calls.size || lastOk !== undefined)) {
        if (calls.size || event.notice) setPhase(lastOk === false ? 'failed' : undefined);
        else if (lastOk) {
          setPhase('done');
          expiry = setTimeout(() => setPhase(undefined), 5000);
        }
        calls.clear();
        lastOk = undefined;
      }
      if (event.type === 'tool' && ['voice_lines', 'search_motions', 'use_motion'].includes(event.name)) {
        active.set(event.id, event.name);
      } else if (event.type === 'end' && active.size) {
        active.clear();
      } else if (event.type !== 'tool-result' || !active.delete(event.id)) return;
      const names = [...active.values()];
      setTools(names);
      if (!names.includes('voice_lines')) setVoice(undefined);
    });
    // The same progress stream also carries narration initiated by the person.
    const offVoice = window.studio.onVoiceProgress(progress => {
      if ([...active.values()].includes('voice_lines')) setVoice(progress);
    });
    return () => {
      pending = false;
      clearTimeout(expiry);
      offBrowser();
      offAgent();
      offVoice();
    };
  }, []);

  return useMemo(() => {
    const activity: Partial<Record<Workspace, string>> = {};
    const recording = browser?.driver === 'recording';
    const operation = browser?.activity?.operation;
    const browserStatus = operation === 'approval' ? 'approval' as const : recording ? 'recording' as const
      : browser?.driver === 'agent' ? 'busy' as const : phase;
    if (browserStatus === 'approval') activity.browser = t('Awaiting approval');
    else if (recording) {
      const seconds = browser.seconds ?? 0;
      activity.browser = t('Recording {0}', { 0: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` });
    } else if (browserStatus === 'busy') {
      const labels = {
        opening: t('Opening'), reading: t('Reading'), clicking: t('Clicking'), typing: t('Typing'),
        scrolling: t('Scrolling'), waiting: t('Waiting for the page'), capturing: t('Capturing'),
        recording: t('Preparing take'), editing: t('Editing'), saving: t('Saving…'), operating: t('Interacting'),
      };
      activity.browser = browser?.loading ? t('Loading page') : operation && operation !== 'approval' ? labels[operation] : t('The agent is browsing');
    } else if (phase === 'failed') activity.browser = t('Failed');
    else if (phase === 'done') activity.browser = t('Completed');
    else if (phase === 'idle') activity.browser = t('Standing by');
    let host = '';
    if (browser?.url && URL.canParse(browser.url)) host = new URL(browser.url).hostname;
    const target = browser?.activity?.host || host;
    // Untitled pages may use the full address as their window title.
    const title = target === host && host && !browser?.loading && !/https?:\/\/|[?#]/i.test(browser?.title ?? '')
      ? browser?.title?.slice(0, 80) : '';
    const count = browser?.tabs?.length ?? 0;
    const browserDetail = [target, title, count > 1 && t('{0} tabs', { 0: count })].filter(Boolean).join(' · ');
    if (tools.includes('voice_lines')) {
      activity.voice = voice ? t('Voicing {0} of {1} lines', { 0: voice.done, 1: voice.of }) : t('Generating narration');
    }
    if (tools.includes('use_motion')) activity.motions = t('Adding a motion');
    else if (tools.includes('search_motions')) activity.motions = t('Searching for motions');
    return { activity, recording, browserStatus, browserDetail, dismissBrowserResult: () => setPhase(undefined) };
  }, [browser, phase, tools, voice, t]);
}
