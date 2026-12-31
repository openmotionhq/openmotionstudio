import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Ellipsis, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { usePreferences } from './preferences';

function clock(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
}

type AudioProps = { src: string; label: string; compact?: boolean };

export function AudioPlayer({ src, label, compact = false }: AudioProps) {
  const { t } = usePreferences();
  const audio = useRef<HTMLAudioElement>(null);
  const options = useId();
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [loop, setLoop] = useState(false);
  const Icon = playing ? Pause : Play;
  const action = t(playing ? 'Pause {0}' : 'Play {0}', { 0: label });
  const silent = muted || !volume;
  const sound = t(silent ? 'Unmute' : 'Mute');

  useLayoutEffect(() => {
    const player = audio.current!;
    return () => player.pause();
  }, []);

  function toggle() {
    const player = audio.current!;
    if (!player.paused) return player.pause();
    setFailed(false);
    if (player.error) player.load();
    // Pause other replies in this conversation, leaving the film and asset previews alone.
    const group = player.closest('[data-audio-group]') ?? player.closest('.markdown');
    group?.querySelectorAll<HTMLAudioElement>('.audio-player > audio').forEach(other => {
      if (other !== player) other.pause();
    });
    void player.play().catch(error => {
      if (error.name !== 'AbortError') setFailed(true);
    });
  }

  return (
    <span className={compact ? 'audio-player compact' : 'audio-player standard'} data-playing={playing}>
      <audio ref={audio} src={src} preload="metadata" loop={loop}
        onLoadedMetadata={() => setFailed(false)}
        onDurationChange={e => setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
        onTimeUpdate={e => setElapsed(e.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onError={() => { setPlaying(false); setFailed(true); }} />
      <button type="button" className="audio-toggle" aria-label={action} data-tip={action} onClick={toggle}>
        <Icon size={compact ? 13 : 16} fill="currentColor" aria-hidden="true" />
      </button>
      <span className="audio-name">{label}</span>
      {failed ? <small role="alert" data-tip={src}>{t('Playback failed.')}</small> :
        <input className="audio-seek" type="range" min={0} max={duration || 1} step={0.01} disabled={!duration}
          aria-label={t('Playback position for {0}', { 0: label })} value={elapsed}
          aria-valuetext={clock(elapsed) + ' / ' + clock(duration)}
          style={{ backgroundSize: (duration ? elapsed / duration * 100 : 0) + '% 3px, 100% 3px' }}
          onChange={e => {
            audio.current!.currentTime = e.currentTarget.valueAsNumber;
            setElapsed(e.currentTarget.valueAsNumber);
          }} />}
      {!compact && <span className="audio-tools">
        <span className="audio-time">{clock(elapsed)} / {duration ? clock(duration) : '--:--'}</span>
        <button className="icon-button" type="button" aria-label={sound} data-tip={sound} onClick={() => {
          const player = audio.current!;
          if (!volume) setVolume(player.volume = 1);
          setMuted(player.muted = !silent);
        }}>
          {silent ? <VolumeX size={15} /> : <Volume2 size={15} />}
        </button>
        <input type="range" aria-label={t('Volume')} min={0} max={1} step={0.01} value={muted ? 0 : volume}
          onChange={e => {
            const player = audio.current!;
            setVolume(player.volume = e.currentTarget.valueAsNumber);
            setMuted(player.muted = false);
          }} />
        <button type="button" className="icon-button audio-more" popoverTarget={options}
          aria-label={t('Playback options')} data-tip={t('Playback options')}><Ellipsis size={16} /></button>
        <span id={options} popover="auto" className="audio-options">
          {t('Playback speed')}
          <span role="group" aria-label={t('Playback speed')}>
            {[0.5, 0.75, 1, 1.25, 1.5, 2].map(speed =>
              <button className="button" type="button" key={speed} aria-pressed={rate === speed}
                onClick={() => {
                  audio.current!.playbackRate = speed;
                  setRate(speed);
                }}>{speed}×</button>)}
          </span>
          <label>{t('Loop')}<input type="checkbox" checked={loop} onChange={e => setLoop(e.currentTarget.checked)} /></label>
        </span>
      </span>}
    </span>
  );
}
