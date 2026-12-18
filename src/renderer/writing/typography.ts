import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { typographyPresets, type ManuscriptDraft, type Typography } from './draft';
import { nativeSelectionPoints } from './nativeText';
import { findWritingScrollport, readWritingViewport } from './writingViewport';

// Measure a live DOM boundary before reflow. Never write to the editable tree or
// move the selection, even when the preferences have keyboard focus.
export function anchorReadingLine(room: HTMLElement, draft: ManuscriptDraft) {
  const port = findWritingScrollport(room);
  const toolbar = room.querySelector('.room-toolbar');
  if (!port || !toolbar) return;
  const { left, right, bottom } = readWritingViewport(port);
  const top = toolbar.getBoundingClientRect().bottom;
  const range = new Range();
  const selection = document.getSelection();
  const field = draft.field;
  const editor = field && room.querySelector<HTMLElement>(`[data-manuscript-field="${field}"]`);
  const saved = field && draft.selections[field];
  if (editor && selection?.focusNode && editor.contains(selection.focusNode)) {
    range.setStart(selection.focusNode, selection.focusOffset);
  } else if (editor && saved) {
    range.setStart(...nativeSelectionPoints(editor, saved).focus);
  }
  range.collapse(true);
  let rect = range.getBoundingClientRect();
  if (!rect.height || rect.bottom <= top || rect.top >= bottom) {
    // A reader may have scrolled far from the last edit.
    if (port.scrollTop === 0) return;
    const point = document.caretPositionFromPoint((left + right) / 2, (top + bottom) / 2);
    if (!point || !room.querySelector('.room-manuscript')?.contains(point.offsetNode)) return;
    range.setStart(point.offsetNode, point.offset);
    range.collapse(true);
    rect = range.getBoundingClientRect();
    if (!rect.height) return;
  }
  const atStart = port.scrollTop === 0;
  return () => {
    const next = range.getBoundingClientRect();
    if (!next.height || (atStart && next.bottom <= bottom)) return;
    port.scrollTop += next.top - Math.max(top, Math.min(rect.top, bottom - next.height));
    draft.scrollTop = port.scrollTop;
  };
}

export function useTypography(room: RefObject<HTMLElement | null>, draft: ManuscriptDraft) {
  const [typography, setTypography] = useState(draft.typography);
  const restoreLine = useRef<(() => void) | undefined>(undefined);

  useLayoutEffect(() => {
    // Resolve the local faces during the entrance, before the first switch.
    for (const { family } of typographyPresets) void document.fonts.load(`400 22px "${family}"`);
    void document.fonts.load('400 22px "Noto Naskh Arabic"', 'م');
  }, []);

  useLayoutEffect(() => {
    restoreLine.current?.();
    restoreLine.current = undefined;
  }, [typography]);

  function changeTypography(next: Typography) {
    if (room.current) restoreLine.current = anchorReadingLine(room.current, draft);
    draft.typography = next;
    setTypography(next);
  }

  return { typography, changeTypography };
}
