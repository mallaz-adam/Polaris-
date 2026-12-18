import type { ReactNode } from 'react';

export function ControlPanel({ id, open, anchor, children }: { id: string; open: boolean; anchor?: string; children: ReactNode }) {
  return (
    <div className="room-tool-note control-panel" id={id} data-open={open} data-anchor={anchor} aria-hidden={!open} inert={!open}>
      {children}
    </div>
  );
}
