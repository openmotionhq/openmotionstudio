import { stat } from 'node:fs/promises';
import type { FilmInfo } from '../../shared/preview';
import { soundFile } from './mix';

async function playableFile(dir: string, src: string) {
  try {
    const file = await stat(await soundFile(dir, src));
    return file.isFile() && file.size > 0;
  } catch {
    return false;
  }
}

// The preview has already matched each take against its voice, caption and spoken
// text. Check the actual playback mapping too: metadata alone cannot be heard.
export async function narrationCheck(dir: string, film: FilmInfo) {
  const mode = film.narrationMode;
  const lines = film.scenes.flatMap(scene => scene.lines).filter(line => line.text.trim());
  const fail = (text: string) => ({ name: 'narration', ok: false, text });
  const recording = film.voice?.startsWith('recording:');
  if (mode && mode !== 'ai' && film.voice)
    return fail('The narration mode conflicts with <Film voice>. Keep AI narration as Lines and original dialogue as separate audio and caption layers.');
  if (mode === 'ai' && (!film.voice || recording || !lines.length))
    return fail('AI narration needs <Film voice="provider:name"> and a stable <Line id> for each utterance. Restore the script before voicing.');
  if (mode && mode !== 'ai') return null;

  // A Sound's time window is only an upper bound. Never infer speech from
  // duration alone: even a short effect can have a film-wide window.
  const mix = film.sounds.find(s => !s.loop && Math.min(s.until - s.at, s.dur ?? Infinity) >= film.seconds * 0.8 &&
    /(?:^|[\/_. -])(?:audition|narration|voiceover|voice-over|voicemix|tts|旁白|配音|试听)(?:[\/_. -]|$)/i.test(s.src));
  if (mix) return fail(`Possible narration mix in <Sound>: ${mix.src}. Keep auditions out of the film. Restore individual Lines and <Film voice>. For an explicitly requested external recording use film.narrationMode="external".`);
  if (!film.voice) {
    if (lines.length && await playableFile(dir, 'voice/lines.json'))
      return fail('Voice clips exist but <Film voice> is missing. Restore it or declare film.narrationMode for intentional captions, original or external audio.');
    return null;
  }
  if (!lines.length) return null;
  const clips = new Map(film.narration.map(clip => [clip.line, clip]));
  const missing: string[] = [];
  const cut: string[] = [];
  for (const line of lines) {
    const clip = clips.get(line.id);
    if (!line.voiced || !film.speech[line.id] || !clip || clip.until <= clip.at ||
        !await playableFile(dir, clip.src))
      missing.push(line.id);
    if (line.over) cut.push(line.id);
  }
  const issues = [
    missing.length && `Narration incomplete: ${missing.length} of ${lines.length} lines are waiting in Voice. Missing or stale: ${missing.join(', ')}. ${recording ? 'Preserve personal takes.' : 'Use voice_lines with just these IDs after approval.'}`,
    cut.length && `Speech cut short: ${cut.join(', ')}. Allow the full clip duration.`,
  ].filter(Boolean);
  return {
    name: 'narration', ok: recording && missing.length > 0 && !cut.length ? null : !issues.length,
    text: [`Voice: ${lines.length - missing.length}/${lines.length} individual clips.`, ...issues].join(' '),
  };
}
