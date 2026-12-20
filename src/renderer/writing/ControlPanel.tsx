import type { ReactNode } from 'react';

export function ControlPanel({ id, open, anchor, changed, children }: {
  id: string;
  open: boolean;
  anchor?: string;
  changed?: boolean; // It was already open for another tool, so it reshapes instead of opening again
  children: ReactNode;
}) {
  return (
    <div className="room-tool-note control-panel" id={id} data-open={open} data-anchor={anchor} data-changed={changed || undefined} aria-hidden={!open} inert={!open}>
      {children}
    </div>
  );
}
