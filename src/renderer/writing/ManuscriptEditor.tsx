import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import type { ManuscriptDraft, ManuscriptField } from './draft';
import { readNativeSelection, readNativeText, restoreNativeSelection, seedNativeText, type NativeSelectionBoundary } from './nativeText';
import { findWritingScrollport } from './writingViewport';
import { CaretDiagnostic } from './CaretDiagnostic';
import { LiftedInk } from './LiftedInk';
import { LiveEmber } from './LiveEmber';
import { TypewriterCarriage } from './TypewriterCarriage';
import { useTypewriterFlow } from './useTypewriterFlow';
import type { ManuscriptLibrary } from '../library/ManuscriptLibrary';
import { useNativeWritingSound } from './sound/WritingSound';

export function ManuscriptEditor({ draft, library, showEmber, diagnostic, spellCheck, flow }: {
  draft: ManuscriptDraft;
  library?: ManuscriptLibrary;
  showEmber: boolean;
  diagnostic: boolean;
  spellCheck: boolean;
  flow: boolean;
}) {
  const root = useRef<HTMLElement>(null);
  const title = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const composing = useRef(false);
  useNativeWritingSound(root);
  useTypewriterFlow(root, composing, flow);

  useLayoutEffect(() => {
    if (!title.current || !body.current) return;
    const fields = { title: title.current, body: body.current };
    const scrollport = findWritingScrollport(fields.body);
    const bookmarks: Partial<Record<ManuscriptField, NativeSelectionBoundary>> = {};
    let pending: ManuscriptField | null = null;
    let snapshotTimer: number | undefined;

    function flushText() {
      window.clearTimeout(snapshotTimer);
      if (pending) {
        draft[pending] = readNativeText(fields[pending]);
        pending = null;
      }
    }

    function recordInput(event: Event) {
      const field = event.currentTarget === fields.title ? 'title' : 'body';
      updatePlaceholder(fields[field]);
      if (pending && pending !== field) flushText();
      pending = field;
      draft.modified = true;
      library?.touch();
      window.clearTimeout(snapshotTimer);
      if (!composing.current) snapshotTimer = window.setTimeout(flushText, 170);
    }

    function recordSelection() {
      const field = draft.field;
      if (!field) return;
      const selection = readNativeSelection(fields[field]) ?? readNativeSelection(fields[field], bookmarks[field]);
      if (selection) draft.selections[field] = selection;
    }

    function rememberBoundary() {
      const field = draft.field;
      const selection = document.getSelection();
      if (!field || !selection?.anchorNode || !selection.focusNode ||
          !fields[field].contains(selection.anchorNode) || !fields[field].contains(selection.focusNode)) return;
      const { anchorNode, anchorOffset, focusNode, focusOffset } = selection;
      bookmarks[field] = { anchorNode, anchorOffset, focusNode, focusOffset };
    }

    function recordFocus(event: FocusEvent) {
      draft.field = event.currentTarget === fields.title ? 'title' : 'body';
    }

    function releaseField() {
      recordSelection();
      flushText();
      composing.current = false;
    }

    function startComposition() {
      composing.current = true;
      window.clearTimeout(snapshotTimer);
    }

    function finishComposition() {
      composing.current = false;
      if (pending) {
        snapshotTimer = window.setTimeout(flushText, 170);
        library?.touch();
      }
    }

    function recordScroll() {
      if (scrollport) draft.scrollTop = scrollport.scrollTop;
    }

    const disconnect = library?.connect({
      collect(closing) {
        // Unfinished input-method text is stored only if this is the last chance.
        if (composing.current && !closing) return;
        // The position goes with every save, so it also survives a crash.
        recordSelection();
        recordScroll();
        flushText();
      },
      retitle(value) {
        draft.title = value;
        draft.selections.title = { anchor: value.length, focus: value.length };
        delete bookmarks.title;
        seedNativeText(fields.title, value);
        updatePlaceholder(fields.title);
      },
    });

    seedNativeText(fields.title, draft.title);
    seedNativeText(fields.body, draft.body);
    for (const field of Object.values(fields)) {
      updatePlaceholder(field);
      field.addEventListener('input', recordInput);
      field.addEventListener('focus', recordFocus);
      field.addEventListener('blur', releaseField);
      field.addEventListener('compositionstart', startComposition);
      field.addEventListener('compositionend', finishComposition);
    }

    const previousField = draft.field;
    const previousSelection = previousField ? draft.selections[previousField] : undefined;
    const previousScroll = draft.scrollTop;
    const returnToPlace = () => {
      if (previousField && previousSelection) {
        fields[previousField].focus({ preventScroll: true });
        restoreNativeSelection(fields[previousField], previousSelection);
      }
      if (scrollport) scrollport.scrollTop = previousScroll;
    };
    // The page cannot take focus during the entrance, so the writer's place waits for its end.
    const waiting = fields.body.closest('[inert]');
    const entranceEnds = new MutationObserver(() => {
      if (waiting?.hasAttribute('inert')) return;
      entranceEnds.disconnect();
      if (document.activeElement === document.body) returnToPlace();
    });
    if (waiting) {
      entranceEnds.observe(waiting, { attributeFilter: ['inert'] });
      if (scrollport) scrollport.scrollTop = previousScroll;
    } else returnToPlace();
    scrollport?.addEventListener('scroll', recordScroll, { passive: true });
    document.addEventListener('selectionchange', rememberBoundary);

    return () => {
      entranceEnds.disconnect();
      recordSelection();
      flushText();
      recordScroll();
      disconnect?.();
      scrollport?.removeEventListener('scroll', recordScroll);
      document.removeEventListener('selectionchange', rememberBoundary);
      composing.current = false;
      for (const field of Object.values(fields)) {
        field.removeEventListener('input', recordInput);
        field.removeEventListener('focus', recordFocus);
        field.removeEventListener('blur', releaseField);
        field.removeEventListener('compositionstart', startComposition);
        field.removeEventListener('compositionend', finishComposition);
      }
    };
  }, [draft, library]);

  function enterBody(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing || composing.current || event.keyCode === 229 || !body.current) return;
    event.preventDefault();
    body.current.focus();
    restoreNativeSelection(body.current, draft.selections.body ?? { anchor: 0, focus: 0 });
  }

  return (
    <>
      <TypewriterCarriage root={root} composing={composing} />
      <article className="room-manuscript" ref={root}>
        <div
          className="room-title manuscript-field" data-manuscript-field="title" dir="auto"
          ref={title} role="textbox" aria-label="Manuscript title" aria-multiline="true"
          contentEditable="plaintext-only" spellCheck={spellCheck} data-placeholder="Untitled" onKeyDown={enterBody}
        />
        <div
          className="room-prose manuscript-field" data-manuscript-field="body" dir="auto"
          ref={body} role="textbox" aria-label="Manuscript body" aria-multiline="true"
          contentEditable="plaintext-only" spellCheck={spellCheck} data-placeholder="Begin writing…"
        />
        {showEmber && <span className="room-ember" aria-hidden="true" />}
        <LiftedInk root={root} composing={composing} />
        <LiveEmber root={root} composing={composing} />
        {diagnostic && <CaretDiagnostic root={root} composing={composing} />}
      </article>
    </>
  );
}

function updatePlaceholder(field: HTMLElement) {
  const first = field.firstChild;
  field.toggleAttribute('data-empty', !first ||
    (first === field.lastChild && (first instanceof HTMLBRElement || first instanceof Text && !first.length)));
}
