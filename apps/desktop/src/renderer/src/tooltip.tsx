// The app's tooltips: any element with `data-tip` (and, for a shortcut, `data-key`) shows its
// tip after a short rest, in one layer over everything, so no panel's edge clips it. It sits
// below the element, or above where there is no room below.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/** How long the pointer rests on a control before its tip shows. */
const DELAY_MS = 450;

type Shown = { tip: string; key: string | null; anchor: DOMRect };

export function Tooltips() {
  const [shown, setShown] = useState<Shown | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const panel = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const node = panel.current;
    if (!node || !shown) return;
    const { anchor } = shown;
    const { width, height } = node.getBoundingClientRect();
    const margin = 8, gap = 6;
    const x = anchor.left + (anchor.width - width) / 2;
    const below = innerHeight - anchor.bottom;
    const above = below < height + gap + margin && anchor.top > below;
    const y = above ? anchor.top - gap - height : anchor.bottom + gap;
    node.style.left = Math.max(margin, Math.min(x, innerWidth - width - margin)) + 'px';
    node.style.top = Math.max(margin, Math.min(y, innerHeight - height - margin)) + 'px';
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
        if (!target.isConnected) return;
        setShown({ tip: target.dataset.tip ?? '', key: target.dataset.key ?? null, anchor: target.getBoundingClientRect() });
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
    <div ref={panel} className="tooltip" role="tooltip">
      <span>{shown.tip}</span>
      {shown.key && <kbd>{shown.key}</kbd>}
    </div>
  );
}
