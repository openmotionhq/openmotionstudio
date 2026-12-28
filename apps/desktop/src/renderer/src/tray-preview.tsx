import { type ComponentProps, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, X } from 'lucide-react';
import { MARK_NOTE, isReferenceVideo, type Mark, type Reference, type ReferenceVideo, type SceneStills } from '../../shared/api';
import { saidText, type FilmInfo } from '../../shared/preview';
import { assetSource } from './asset-preview';
import { askPlace, timecode } from './preview';
import { usePreferences } from './preferences';

/** Keep the card outside the scrolling tray. Only mount media after a deliberate hover. */
export function TrayRow({ card, children, ...props }: ComponentProps<'li'> & { card: ReactNode }) {
  const row = useRef<HTMLLIElement>(null);
  const [hover, setHover] = useState(false);
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  useLayoutEffect(() => {
    if (!hover) return;
    const hide = () => { setHover(false); setAnchor(null); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') hide(); };
    const timer = window.setTimeout(() => {
      setAnchor(row.current?.querySelector('.reference-kind')?.getBoundingClientRect() ?? null);
    }, 200);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    window.addEventListener('keydown', escape);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
      window.removeEventListener('keydown', escape);
    };
  }, [hover]);
  const close = () => { setHover(false); setAnchor(null); };
  return <li {...props} ref={row} onMouseEnter={() => setHover(true)} onMouseLeave={close} onPointerDown={close}>
    {children}
    {anchor && createPortal(<div role="tooltip" className="tray-preview" style={{
      left: Math.max(8, Math.min(anchor.left, innerWidth - 164)),
      ...(anchor.top >= 240 || anchor.top >= innerHeight - anchor.bottom
        ? { bottom: innerHeight - anchor.top + 8, maxHeight: Math.min(300, anchor.top - 16) }
        : { top: anchor.bottom + 8, maxHeight: Math.min(300, innerHeight - anchor.bottom - 16) }),
    }}>{card}</div>, document.body)}
  </li>;
}

function Media({ src, name, kind }: { src: string; name: string; kind?: ReferenceVideo['kind'] }) {
  const { t } = usePreferences();
  const [failed, setFailed] = useState(false);
  const [duration, setDuration] = useState<number>();
  const font = kind === 'font' || /\.(woff2?|ttf|otf)$/i.test(name);
  useEffect(() => {
    if (!font) return;
    let live = true;
    const face = new FontFace('TraySpecimen', 'url(' + JSON.stringify(src) + ')');
    face.load().then(() => { if (live) document.fonts.add(face); }, () => { if (live) setFailed(true); });
    return () => { live = false; document.fonts.delete(face); };
  }, [font, src]);
  if (failed) return null;
  if (font) return <div className="tray-specimen">{t('Aa Bb 123')}</div>;
  if (kind === 'audio' || /\.(wav|mp3|ogg|flac|aac|m4a)$/i.test(name)) return <>
    <audio preload="metadata" src={src} onLoadedMetadata={e => setDuration(e.currentTarget.duration)} onError={() => setFailed(true)} />
    <small className="mono">{name.split('.').pop()?.toUpperCase()} {duration !== undefined && Number.isFinite(duration) && timecode(duration)}</small>
  </>;
  if (kind === 'clip' || isReferenceVideo(name)) return <video src={src + '#t=0.01'} muted preload="metadata" onError={() => setFailed(true)} />;
  if (kind === 'image' || /\.(png|jpe?g|webp|gif|svg|avif|bmp)$/i.test(name)) return <img src={src} alt="" onError={() => setFailed(true)} />;
  return null;
}

type PreviewProps = { film: FilmInfo | null; stills: SceneStills | null } & (
  { item: Reference; file?: ReferenceVideo; mark?: never } |
  { mark: Mark; item?: never; file?: never }
);

export function TrayPreview({ film, stills, item, file, mark }: PreviewProps) {
  const { t } = usePreferences();
  const at = mark?.t ?? item?.time;
  const scene = film?.scenes.find(s => item?.scene ? s.id === item.scene : at !== undefined && at >= s.start && at < s.start + s.duration);
  const line = scene?.lines.find(l => l.id === item?.line);
  const frames = scene && stills?.[scene.id];
  const start = line?.start ?? at;
  const end = mark?.end ?? line?.end ?? (scene && item?.kind === 'scene' ? scene.start + scene.duration : undefined);
  const moment = item?.kind === 'scene' && scene ? scene.start + scene.duration / 2 : start;
  const frame = frames?.length && scene && moment !== undefined
    ? frames[Math.max(0, Math.min(frames.length - 1, Math.floor((moment - scene.start) / scene.duration * frames.length)))] : null;
  const layer = item?.layer && film ? [...(scene?.layers ?? []), ...film.layers].find(l => l.id === item.layer) : undefined;
  const box = mark ? (mark.end === undefined ? mark.box : undefined) : layer && film ?
    { x: layer.x / film.width, y: layer.y / film.height, w: layer.w / film.width, h: layer.h / film.height } : undefined;
  const path = item?.path;
  const src = file ? 'oms-preview://reference/' + file.id : item?.kind === 'asset' && path ? assetSource({ path }) : null;
  const narration = line ? saidText(line) : item?.kind === 'scene' ? scene?.lines.map(saidText).join(' ') : null;
  return <>
    {src && item && <Media key={src} src={src} name={file?.file ?? path ?? item.label} kind={file?.kind} />}
    {film && (frame || box) && <div className="tray-frame" style={{ width: Math.min(142, 80 * film.width / film.height), aspectRatio: film.width / film.height }}>
      {frame && <img src={frame} alt="" />}
      {box && <span style={{ left: box.x * 100 + '%', top: box.y * 100 + '%', width: box.w * 100 + '%', height: box.h * 100 + '%' }} />}
    </div>}
    {film && film.seconds > 0 && start !== undefined && end !== undefined && <div className="tray-interval" aria-hidden="true">
      <span style={{ left: start / film.seconds * 100 + '%', width: (end - start) / film.seconds * 100 + '%' }} />
    </div>}
    {start !== undefined && <small className="mono">{timecode(start)}{end !== undefined && ' – ' + timecode(end)}</small>}
    {item && <strong>{item.label}</strong>}
    {narration && narration !== item?.label && <p>{narration}</p>}
    {item?.note && <p>{item.note}</p>}
    {mark?.note && <p>{mark.note}</p>}
    {mark?.changes?.map((change, i) => <small key={i}>{change.property} · {change.from} → {change.to}</small>)}
    {file ? <small>{[file.file.split('.').pop()?.toUpperCase(), file.width && file.height ? file.width + ' × ' + file.height : '', file.seconds > 0 && timecode(file.seconds), Math.max(1, Math.round(file.bytes / 1024)) + ' KB'].filter(Boolean).join(' · ')}</small>
      : item && <small>{[t(item.kind), item.scene, item.kind === 'asset' ? path : item.detail ?? path].filter(Boolean).join(' · ')}</small>}
  </>;
}

/** Keep edits local until the user commits the entire selection. */
export function ReferenceMarkPopover({ items, editing, disabled, anchor, rect, onCancel, onConfirm }: {
  items: Reference[];
  editing: boolean;
  disabled: boolean;
  anchor: HTMLButtonElement;
  rect: DOMRect;
  onCancel(): void;
  onConfirm(items: Reference[]): void;
}) {
  const { t } = usePreferences();
  const [notes, setNotes] = useState(() => items.map(item => item.note ?? ''));
  const panel = useRef<HTMLDivElement>(null);
  const title = editing ? t('Edit mark') : t('Add mark');
  const first = items[0]!;
  const batch = items.length > 1;

  useLayoutEffect(() => {
    const node = panel.current!;
    const place = () => {
      // Context menus and the full-size asset viewer disappear when their action runs.
      const live = anchor.getBoundingClientRect();
      const at = live.width && live.height ? live : rect;
      const { left, top } = askPlace(at, node.offsetWidth, node.offsetHeight, innerWidth, innerHeight);
      node.style.left = left + 'px';
      node.style.top = top + 'px';
    };
    place();
    node.querySelector('textarea')?.focus({ preventScroll: true });
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [anchor, rect]);

  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (!panel.current?.contains(event.target as Node)) onCancel();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return;
      event.stopPropagation();
      onCancel();
      anchor.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', escape, true);
    };
  }, [anchor, onCancel]);

  function confirm() {
    if (!disabled) onConfirm(items.map((item, i) => ({ ...item, note: notes[i]!.trim() })));
  }
  return createPortal(
    <div ref={panel} className="mark-ask pick-editor reference-mark" role="dialog" aria-label={title}
      data-update-draft={notes.some((note, i) => note !== (items[i]?.note ?? ''))}>
      <div className="pick-heading">
        <span className="reference-kind">{t(first.kind)}</span>
        <div className="pick-identity">
          <strong>{batch ? `${title} · ${items.length}` : first.label}</strong>
          {!batch && (first.scene || first.time !== undefined) &&
            <small>{[first.scene, first.time !== undefined ? timecode(first.time) : ''].filter(Boolean).join(' · ')}</small>}
        </div>
        <button type="button" className="icon-button" aria-label={t('Cancel')} onClick={onCancel}><X size={15} /></button>
      </div>
      <div className="pick-body">
        {items.map((item, i) => <section key={i}>
          {batch && <strong>{item.label}</strong>}
          <textarea rows={2}
            aria-label={t('Note for {0}', {0: item.label})} placeholder={t('What should change here? (optional)')}
            value={notes[i]} maxLength={MARK_NOTE}
            onChange={event => {
              const value = event.currentTarget.value;
              setNotes(current => current.map((note, n) => n === i ? value : note));
            }}
            onKeyDown={event => {
              if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              const next = event.currentTarget.closest('section')?.nextElementSibling?.querySelector('textarea');
              if (next) next.focus();
              else confirm();
            }} />
        </section>)}
      </div>
      <div className="ask-actions pick-actions">
        <button type="button" className="button primary" disabled={disabled} onClick={confirm}>
          {!editing && <Plus size={14} />}{editing ? t('Save') : title}
        </button>
      </div>
    </div>, document.body,
  );
}
