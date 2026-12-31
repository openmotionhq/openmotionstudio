import { type ReactNode, useEffect, useId, useRef, useState } from 'react';

type Props = {
  label: string;
  trigger: ReactNode;
  triggerClass: string;
  children: ReactNode;
};

/** Native auto popovers handle mutual exclusion, outside clicks and Escape.
 * Keep the card open while keyboard focus is inside it. Button actions dismiss it. */
export function HoverPopover({ label, trigger, triggerClass, children }: Props) {
  const id = useId();
  const [active, setActive] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const cancel = () => clearTimeout(timer.current);

  useEffect(() => {
    if (!active) return;
    const dismiss = () => {
      cancel();
      panel.current?.hidePopover();
      setActive(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss();
    };
    const scroll = (event: Event) => {
      if (!(event.target instanceof Node && panel.current?.contains(event.target))) dismiss();
    };
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('blur', dismiss);
    window.addEventListener('keydown', escape);
    return () => {
      cancel();
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('blur', dismiss);
      window.removeEventListener('keydown', escape);
    };
  }, [active]);

  function leave() {
    cancel();
    timer.current = setTimeout(() => {
      if (!panel.current?.matches(':focus-within')) {
        panel.current?.hidePopover();
        setActive(false);
      }
    }, 200);
  }

  return (
    <div className="hover-popover" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) panel.current?.hidePopover();
    }}>
      <button type="button" className={triggerClass} aria-label={label}
        popoverTarget={id} popoverTargetAction="show"
        onMouseEnter={() => {
          cancel();
          setActive(true);
          timer.current = setTimeout(() => panel.current?.showPopover(), 250);
        }}
        onMouseLeave={leave} onClick={cancel}>
        {trigger}
      </button>
      <div id={id} ref={panel} popover="auto" className="hover-panel" role="group" aria-label={label}
        onToggle={event => setActive(event.currentTarget.matches(':popover-open'))}
        onMouseEnter={cancel} onMouseLeave={leave}
        onClick={event => {
          if (event.target instanceof Element && event.target.closest('button:not(:disabled)')) {
            panel.current?.hidePopover();
          }
        }}>
        {children}
      </div>
    </div>
  );
}
