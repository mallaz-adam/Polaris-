import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type FocusEvent, type KeyboardEvent, type MouseEvent } from 'react';
import type { Note } from '../../../shared/library-types.cjs';
import type { ManuscriptLibrary } from '../../library/ManuscriptLibrary';
import { findWords } from './findWords';
import './notes.css';

const longestQuote = 600;
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

type Props = {
  library: ManuscriptLibrary;
  words: () => HTMLElement | null | undefined; // The text the notes are beside
  leave: () => unknown; // Returns the writer to that text
};

function selectedWords(text: HTMLElement | null | undefined) {
  const selection = document.getSelection();
  if (!text || !selection || selection.isCollapsed || !text.contains(selection.anchorNode) || !text.contains(selection.focusNode)) return '';
  return selection.toString().trim().slice(0, longestQuote);
}

/** A quiet space at the side of the page. It opens over the margin, so the words never move. */
export function NotesDock({ library, words, leave }: Props) {
  const notes = useSyncExternalStore(library.subscribe, library.noteList);
  const [open, setOpen] = useState(false);
  const [marked, setMarked] = useState(false); // Words are selected, ready to be noted
  const [deleted, setDeleted] = useState<Note>();
  const [lost, setLost] = useState<string>(); // A note whose words have since changed
  const [problem, setProblem] = useState('');
  const dock = useRef<HTMLElement>(null);
  const next = useRef<string>(undefined);

  useLayoutEffect(() => {
    if (!open || !next.current) return;
    const field = dock.current?.querySelector<HTMLElement>(`[data-note="${next.current}"] textarea`);
    next.current = undefined;
    field?.focus({ preventScroll: true });
    field?.closest('li')?.scrollIntoView({ block: 'nearest' });
  });

  useEffect(() => {
    const mark = () => setMarked(Boolean(selectedWords(words())));
    document.addEventListener('selectionchange', mark);
    return () => document.removeEventListener('selectionchange', mark);
  }, []);

  function add() {
    setDeleted(undefined);
    const quote = selectedWords(words());
    const waiting = library.noteList().find((note) => !note.body.trim() && note.quote === quote);
    next.current = waiting?.id ?? library.addNote(quote);
    setOpen(true);
  }

  function show() {
    // With nothing written yet, or with words selected, the writer came to write.
    if (!notes.length || selectedWords(words())) add();
    else setOpen(true);
  }

  function close() {
    setOpen(false);
    setDeleted(undefined);
    setProblem('');
    leave();
  }

  const latest = useRef({ open, add, close });
  latest.current = { open, add, close };
  useEffect(() => {
    function answer(event: globalThis.KeyboardEvent) {
      if (event.code !== 'KeyM' || !event.ctrlKey || !event.shiftKey || event.altKey || event.metaKey || event.repeat) return;
      if (dock.current?.closest('[inert]')) return;
      event.preventDefault();
      if (latest.current.open && dock.current?.contains(document.activeElement)) latest.current.close();
      else latest.current.add();
    }
    document.addEventListener('keydown', answer);
    return () => document.removeEventListener('keydown', answer);
  }, []);

  async function remove(note: Note, offerBack: boolean) {
    setProblem('');
    // The focused control is about to disappear. Focus stays in the notes.
    if (dock.current?.contains(document.activeElement)) dock.current.querySelector<HTMLElement>('.notes-panel')?.focus({ preventScroll: true });
    try {
      await library.deleteNote(note.id);
      setDeleted(offerBack ? note : undefined);
    } catch {
      setProblem('This note could not be deleted.');
    }
  }

  function leaveNote(event: FocusEvent<HTMLTextAreaElement>, id: string) {
    // Switching to another window also blurs. The note is then still the active one.
    if (document.activeElement === event.currentTarget || event.currentTarget.value.trim()) return;
    const note = library.noteList().find((item) => item.id === id);
    if (note) void remove(note, false);
  }

  function reveal({ id, quote }: Note) {
    const text = words();
    const range = text && findWords(text, quote);
    setLost(range ? undefined : id);
    const port = text?.closest<HTMLElement>('[data-writing-scrollport]');
    if (!range || !port) return;
    const place = range.getBoundingClientRect();
    port.scrollBy({ top: place.top - port.getBoundingClientRect().top - port.clientHeight * .36, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    document.getSelection()?.setBaseAndExtent(range.startContainer, range.startOffset, range.endContainer, range.endOffset);
  }

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.nativeEvent.isComposing || !open) return;
    event.preventDefault();
    event.stopPropagation();
    close();
  }

  const keepSelection = (event: MouseEvent) => event.preventDefault();
  const count = notes.filter((note) => note.body.trim()).length;

  return <aside className="notes-dock" ref={dock} aria-label="Notes" data-open={open || undefined} onKeyDown={closeOnEscape}>
    <button type="button" className="notes-handle" data-marked={marked || undefined} aria-expanded={open} aria-keyshortcuts="Control+Shift+M" inert={open}
      aria-label={marked ? 'Note these words' : count ? `Notes, ${count}` : 'Notes'} onMouseDown={keepSelection} onClick={show}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4.8h12a1 1 0 0 1 1 1v8.4l-5 5H6a1 1 0 0 1-1-1V5.8a1 1 0 0 1 1-1Z" /><path d="M19 14.2h-4a1 1 0 0 0-1 1v4M8.6 9h6.8M8.6 12.4h4" /></svg>
      <span aria-hidden="true">{marked ? 'Note these words' : count || ''}</span>
    </button>
    <div className="notes-panel" tabIndex={-1} inert={!open}>
      <header>
        <strong>Notes</strong>
        <button type="button" className="notes-button" data-notes="add" onMouseDown={keepSelection} onClick={add}>New note</button>
        <button type="button" className="notes-button" data-notes="close" aria-label="Close notes" onMouseDown={keepSelection} onClick={close}><span aria-hidden="true">×</span></button>
      </header>
      {problem && <p role="alert">{problem}</p>}
      <ul>
        {notes.map((note) => <li key={note.id} data-note={note.id}>
          {note.quote && <button type="button" className="note-quote" dir="auto" aria-label={`Show in the text: ${note.quote}`}
            onMouseDown={keepSelection} onClick={() => reveal(note)}>{note.quote}</button>}
          {lost === note.id && <p role="status">These words are no longer in the text.</p>}
          <textarea dir="auto" rows={1} aria-label="Note" placeholder="Write a note…" spellCheck={false} defaultValue={note.body}
            onInput={(event) => library.changeNote(note.id, event.currentTarget.value)} onBlur={(event) => leaveNote(event, note.id)} />
          <footer>
            <small>{dateFormat.format(note.createdAt)}</small>
            <button type="button" className="notes-button" aria-label="Delete note" onMouseDown={keepSelection}
              onClick={() => void remove(library.noteList().find(({ id }) => id === note.id) ?? note, Boolean(note.body.trim()))}>Delete</button>
          </footer>
        </li>)}
      </ul>
      {deleted && <p className="notes-undo" role="status">Note deleted.
        <button type="button" className="notes-button" onClick={() => { library.undeleteNote(deleted); setDeleted(undefined); }}>Undo</button></p>}
      {!notes.length && !deleted && <p>Select words in the text to write a note beside them, or begin a new one. Notes are only for you.</p>}
    </div>
  </aside>;
}
