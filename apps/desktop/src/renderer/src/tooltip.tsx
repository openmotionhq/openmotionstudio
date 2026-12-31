// The app's tooltips: any element with `data-tip` (and, for a shortcut, `data-key`) shows its
// tip after a short rest, in one layer over everything, so no panel's edge clips it. It sits
// below the element, or above where there is no room below.

import { createPortal } from 'react-dom';
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';

/** How long the pointer rests on a control before its tip shows. */
const DELAY_MS = 450;

type Shown = { popover: HTMLElement | null; tip: string; key: string | null; anchor: DOMRect };

export function Tooltips() {
  const [shown, setShown] = useState<Shown | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    const owner = shown?.popover;
    if (!owner) return;
    const hide = () => setShown(null);
    owner.addEventListener('beforetoggle', hide);
    return () => owner.removeEventListener('beforetoggle', hide);
  }, [shown]);

  useEffect(() => {
    let current: HTMLElement | null = null;
    const hide = () => {
      clearTimeout(timer.current);
      current = null;
      setShown(null);
    };
    const over = (event: PointerEvent) => {
      const target = (event.target as Element | null)?.closest<HTMLElement>('[data-tip]') ?? null;
      if (target === current) return;
      hide();
      if (!target) return;
      current = target;
      timer.current = setTimeout(() => {
        if (!target.isConnected || !target.getClientRects().length) return;
        const popover = target.closest<HTMLElement>(':popover-open');
        setShown({ popover, tip: target.dataset.tip ?? '', key: target.dataset.key ?? null, anchor: target.getBoundingClientRect() });
      }, DELAY_MS);
    };
    addEventListener('pointerover', over);
    addEventListener('pointerdown', hide, true);
    addEventListener('keydown', hide, true);
    addEventListener('blur', hide);
    addEventListener('resize', hide);
    addEventListener('scroll', hide, true);
    return () => {
      hide();
      removeEventListener('pointerover', over);
      removeEventListener('pointerdown', hide, true);
      removeEventListener('keydown', hide, true);
      removeEventListener('blur', hide);
      removeEventListener('resize', hide);
      removeEventListener('scroll', hide, true);
    };
  }, []);

  if (!shown?.tip) return null;
  return (
    <TooltipPanel anchor={shown.anchor}>
      <span>{shown.tip}</span>
      {shown.key && <kbd>{shown.key}</kbd>}
    </TooltipPanel>
  );
}

/** Passive content only. The top layer keeps tips visible over dialogs and popovers. */
export function TooltipPanel({ anchor, preview = false, children }: {
  anchor: DOMRect;
  preview?: boolean;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = panel.current;
    if (!node) return;
    node.showPopover();
    const { width, height } = node.getBoundingClientRect();
    const margin = 8, gap = preview ? 8 : 6;
    const x = preview ? anchor.left : anchor.left + (anchor.width - width) / 2;
    const below = innerHeight - anchor.bottom;
    const above = (preview && anchor.top >= 240) || (anchor.top > below && (preview || below < height + gap + margin));
    node.style.left = Math.max(margin, Math.min(x, innerWidth - width - margin)) + 'px';
    // Anchor the near edge so media loading cannot push the preview over its trigger.
    const space = Math.max(0, (above ? anchor.top : below) - margin - gap);
    if (preview) node.style.maxHeight = Math.min(300, space) + 'px';
    const offset = above ? innerHeight - anchor.top : anchor.bottom;
    const edge = Math.max(margin, Math.min(offset + gap, innerHeight - (preview ? Math.min(height, space) : height) - margin));
    node.style.top = above ? 'auto' : edge + 'px';
    node.style.bottom = above ? edge + 'px' : 'auto';
  }, [anchor, preview]);

  return createPortal(
    <div ref={panel} className={preview ? 'tray-preview' : 'tooltip'} role="tooltip" popover="manual">
      {children}
    </div>, document.body,
  );
}
