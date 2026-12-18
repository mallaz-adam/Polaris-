import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ManuscriptDraft } from './draft';
import { readNativeText, restoreNativeSelection } from './nativeText';

export type InteractionState = 'presence' | 'writing' | 'solitude';

declare global {
  interface Window {
    polarisDesktop?: { onToggleSolitude(callback: () => void): () => void };
  }
}

const idleDelay = 1450;
const countInterval = 550;
const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' });
const numberFormat = new Intl.NumberFormat();

export function useWritingChrome(
  draft: ManuscriptDraft,
  preview?: InteractionState,
  clearPreview?: () => void,
) {
  const room = useRef<HTMLElement>(null);
  const count = useRef<HTMLOutputElement>(null);
  const [requestedSolitude, setSolitude] = useState(false);
  const solitude = preview ? preview === 'solitude' : requestedSolitude;

  function toggleSolitude() {
    if (room.current?.closest('[inert]')) return;
    if (preview) {
      clearPreview?.();
      setSolitude(preview !== 'solitude');
    } else {
      setSolitude((value) => !value);
    }
  }

  function restoreEditorFocus() {
    const field = draft.field;
    if (!field) return false;
    const editor = room.current?.querySelector<HTMLElement>(`[data-manuscript-field="${field}"]`);
    if (!editor) return false;
    if (editor === document.activeElement) return true;
    const selection = draft.selections[field];
    editor.focus({ preventScroll: true });
    if (selection) restoreNativeSelection(editor, selection);
    return document.activeElement === editor;
  }

  useEffect(() => window.polarisDesktop?.onToggleSolitude(toggleSolitude), [preview, clearPreview]);

  useLayoutEffect(() => {
    const container = room.current;
    const output = count.current;
    const body = container?.querySelector<HTMLElement>('[data-manuscript-field="body"]');
    if (!container || !output || !body) return;
    let deadline = 0;
    let timer: number | undefined;
    let countTimer: number | undefined;
    let composing = false;
    let countPending = false;

    function updateCount(text: string) {
      let words = 0;
      for (const segment of segmenter.segment(text)) {
        if (segment.isWordLike) words++;
      }
      output!.textContent = `${numberFormat.format(words)} ${words === 1 ? 'word' : 'words'}`;
    }

    function settle() {
      timer = undefined;
      if (composing) return;
      const remaining = deadline - performance.now();
      if (remaining > 0) {
        timer = window.setTimeout(settle, remaining);
        return;
      }
      container!.removeAttribute('data-writing');
    }

    function refreshCount() {
      countTimer = undefined;
      if (composing || !countPending) return;
      updateCount(readNativeText(body!));
      countPending = false;
    }

    function activity(event: Event) {
      if (!(event.target instanceof HTMLElement) || !event.target.dataset.manuscriptField) return;
      if (event.type === 'compositionstart') composing = true;
      if (event.type === 'compositionend') composing = false;
      countPending ||= event.target === body && event.type === 'input';
      if (!composing && countPending) countTimer ??= window.setTimeout(refreshCount, countInterval);
      if (!container!.hasAttribute('data-writing')) container!.setAttribute('data-writing', '');
      deadline = performance.now() + idleDelay;
      timer ??= window.setTimeout(settle, idleDelay);
    }

    updateCount(draft.body);
    const events = ['input', 'compositionstart', 'compositionend'] as const;
    for (const event of events) container.addEventListener(event, activity);
    return () => {
      for (const event of events) container.removeEventListener(event, activity);
      window.clearTimeout(timer);
      window.clearTimeout(countTimer);
      container.removeAttribute('data-writing');
    };
  }, [draft]);

  return { room, count, solitude, toggleSolitude, restoreEditorFocus };
}
