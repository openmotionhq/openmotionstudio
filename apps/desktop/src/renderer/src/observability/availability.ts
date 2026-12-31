import { useEffect, useState } from 'react';

// The project-keyed assistant remounts on project changes. A write or clear
// notification wins over an earlier lookup still in flight.
export function missingDiagnosticsHandler(error: unknown) {
  return String(error).includes("No handler registered for 'agent:diagnostics'");
}

export function useDiagnosticsAvailable(onMismatch?: () => void) {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    let pending = true;
    const stop = window.studio.onDiagnosticsAvailable?.(value => {
      pending = false;
      setAvailable(value);
    });
    window.studio.diagnostics?.('project', 'available').then(report => {
      if (pending) setAvailable(report?.available === true && !report.unavailable);
    }).catch(error => {
      if (pending && missingDiagnosticsHandler(error)) onMismatch?.();
    });
    return () => { pending = false; stop?.(); };
  }, [onMismatch]);
  return available;
}
