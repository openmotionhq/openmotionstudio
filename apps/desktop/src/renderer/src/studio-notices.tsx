import { useEffect, useRef, useState } from 'react';
import { CircleHelp, TriangleAlert } from 'lucide-react';
import type { StudioNotice } from '../../shared/api';
import { Dialog } from './dialog';
import { usePreferences } from './preferences';
import { useToast } from './toast';
import './studio-notices.css';

type Question = StudioNotice & { id: string };

export function StudioNotices() {
  const [question, setQuestion] = useState<Question>();
  const { notify, toast } = useToast();
  useEffect(() => window.studio.onNotice(({ id, ...notice }) => {
    if (id) setQuestion({ ...notice, id });
    else notify([notice.message, notice.detail].filter(Boolean).join(' '),
      notice.type === 'error' || notice.type === 'warning' ? 'error' : 'info');
  }), []);
  return <>{toast}{question && <Decision key={question.id} notice={question} dismiss={() => setQuestion(undefined)} />}</>;
}

function Decision({ notice, dismiss }: { notice: Question; dismiss(): void }) {
  const { t } = usePreferences();
  const checked = useRef<HTMLInputElement>(null);
  const sent = useRef(false);
  const cancel = notice.cancelId ?? 0;
  const buttons = notice.buttons ?? [t('Close')];
  const Icon = notice.type === 'warning' ? TriangleAlert : CircleHelp;
  function answer(response: number) {
    if (sent.current) return;
    sent.current = true;
    dismiss();
    void window.studio.answerNotice(notice.id, response, checked.current?.checked ?? false);
  }
  return <Dialog label={notice.message} onClose={() => answer(cancel)}>
    <section className="studio-decision">
      {notice.title && notice.title !== 'OpenMotionStudio' && <small>{notice.title}</small>}
      <h2><Icon size={20} aria-hidden="true" /><span>{notice.message}</span></h2>
      {notice.detail && <p>{notice.detail}</p>}
      {notice.checkboxLabel && <label><input type="checkbox" ref={checked} defaultChecked={notice.checkboxChecked} />
        {notice.checkboxLabel}</label>}
      <div className="dialog-actions">
        {buttons.map((label, index) => {
          const primary = index === (cancel === buttons.length - 1 ? 0 : buttons.length - 1);
          return <button key={index} type="button" data-response={index}
            data-autofocus={index === (notice.defaultId ?? cancel) ? '' : undefined}
            className={primary ? notice.destructive ? 'button discard' : 'button primary' : 'button'}
            onClick={() => answer(index)}>{label}</button>;
        })}
      </div>
    </section>
  </Dialog>;
}
