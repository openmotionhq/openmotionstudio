// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { Diagnostics } from '../observability/panel';
import { missingDiagnosticsHandler, useDiagnosticsAvailable } from '../observability/availability';

it('distinguishes a stale main process from a storage failure', () => {
  expect(missingDiagnosticsHandler(new Error("Error invoking remote method 'agent:diagnostics': Error: No handler registered for 'agent:diagnostics'"))).toBe(true);
  expect(missingDiagnosticsHandler(new Error('SQLITE_BUSY'))).toBe(false);
});

it('opens a compression, switches to the timeline and does not poll after closing', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const diagnostics = vi.fn().mockResolvedValue({ turns: [
    { id:'1', start:100, status:'active', agent:'codex', events:[
      {kind:'context',used:900,at:102}, {kind:'compacted',before:900,at:103}, {kind:'context',used:180,at:104},
      {kind:'tool',name:'still',at:105,ms:10}
    ] }
  ] });
  vi.stubGlobal('studio',{ diagnostics, diagnosticView: async()=>({ title:'Demo',marker:-2 }) });
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  Object.assign(HTMLDialogElement.prototype,{showModal:vi.fn(),close:vi.fn()});
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    await act(async()=>root.render(<Diagnostics/>));
    expect(document.querySelector('.od-disclosure')?.textContent).toContain('80.0%');
    const timeline = [...document.querySelectorAll('button')].find(b=>b.textContent==='Execution')!;
    act(()=>timeline.click());
    expect(host.querySelector('.od-timeline')?.textContent).toContain('still');
    expect(host.querySelector('dialog')).toBeNull();
    expect(host.querySelector('select')).toBeNull();
    expect(host.querySelectorAll('.studio-select [role=combobox]')).toHaveLength(3);
  } finally {
    act(()=>root.unmount());
    host.remove();
    const count = diagnostics.mock.calls.length;
    vi.advanceTimersByTime(5000);
    expect(diagnostics).toHaveBeenCalledTimes(count);
    vi.restoreAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
  expect(diagnostics).toHaveBeenCalledWith('session','history',0,undefined);
});

it('shows the entry only for stored data and ignores a stale initial result', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  let notify!: (value: boolean) => void;
  let finish!: (value: {available: boolean}) => void;
  const stop = vi.fn();
  const diagnostics = vi.fn().mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce({ available: true }).mockRejectedValueOnce(Error('offline'));
  vi.stubGlobal('studio', { diagnostics, onDiagnosticsAvailable: (fn: typeof notify) => { notify = fn; return stop; } });
  const host = document.createElement('div');
  const root = createRoot(host);
  function Probe() { return useDiagnosticsAvailable() ? <button/> : null; }
  try {
    await act(async () => root.render(<Probe key="empty"/>));
    expect(host.childElementCount).toBe(0);
    act(() => notify(true));
    await act(async () => finish({available:false}));
    expect(host.childElementCount).toBe(1);
    act(() => notify(false));
    expect(host.childElementCount).toBe(0);
    await act(async () => root.render(<Probe key="existing"/>));
    expect(host.childElementCount).toBe(1);
    await act(async () => root.render(<Probe key="offline"/>));
    expect(host.childElementCount).toBe(0);
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
  expect(stop).toHaveBeenCalledTimes(3);
});
