import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent, type MouseEvent } from 'react';
import type { ArchiveEntry, ArchiveListing, ExportFormat } from '../../shared/library-types.cjs';
import type { ManuscriptLibrary } from './ManuscriptLibrary';
import type { ArchiveOrder } from './preferences';
import './library.css';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const nameOf = ({ title, excerpt }: ArchiveEntry) => title || excerpt.split('\n')[0] || 'Untitled';

export function useSaveState(library: ManuscriptLibrary) {
  return useSyncExternalStore(library.subscribe, library.saveState);
}

type Props = { library: ManuscriptLibrary; open: boolean; keepEditorFocus: (event: MouseEvent) => void };

const orders: { id: ArchiveOrder; name: string }[] = [
  { id: 'updatedAt', name: 'Last changed' },
  { id: 'createdAt', name: 'Created' },
];

export function ArchivePanel({ library, open, keepEditorFocus }: Props) {
  const [listing, setListing] = useState<ArchiveListing>();
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState(library.preferences.archiveOrder);
  const [setAside, showSetAside] = useState(false);
  const [active, setActive] = useState<{ id: string; action: 'delete' | 'rename' }>();
  const [problem, setProblem] = useState('');
  const [notice, setNotice] = useState('');
  const panel = useRef<HTMLDivElement>(null);
  const request = useRef(0);
  const current = library.draft().id;
  const entries = setAside ? listing?.deleted : listing && [...listing.entries].sort((a, b) => b[order] - a[order]);

  async function refresh(search = query) {
    const turn = ++request.current;
    try {
      const found = await library.list(search);
      if (turn === request.current) setListing(found);
    } catch {
      if (turn === request.current) setProblem('The archive could not be read.');
    }
  }

  useEffect(() => {
    setActive(undefined);
    if (!open) return;
    setProblem('');
    setNotice('');
    setQuery('');
    showSetAside(false);
    void refresh('');
  }, [open]);

  useEffect(() => {
    if (!open || !query) return;
    const timer = window.setTimeout(() => void refresh(), 140);
    return () => window.clearTimeout(timer);
  }, [query]);

  // The focused control is about to disappear. Losing focus would close the panel.
  function holdFocus() {
    if (panel.current?.contains(document.activeElement)) panel.current.focus();
  }

  async function attempt(action: () => Promise<unknown>, message: string) {
    setProblem('');
    try {
      if (await action() === false) setProblem('Your current manuscript could not be saved, so it stays open.');
    } catch {
      setProblem(message);
    }
  }

  async function change(action: () => Promise<unknown>, message: string) {
    step(undefined);
    await attempt(action, message);
    await refresh();
  }

  async function backUp() {
    setNotice('');
    await attempt(async () => {
      const folder = await library.backUp();
      if (folder) setNotice(`Copied to “${folder}”.`);
    }, 'The backup could not be completed.');
  }

  function step(next: typeof active) {
    holdFocus();
    setActive(next);
  }

  function turnTo(deleted: boolean) {
    step(undefined);
    showSetAside(deleted);
  }

  function rename(event: FormEvent<HTMLFormElement>, entry: ArchiveEntry) {
    event.preventDefault();
    const title = String(new FormData(event.currentTarget).get('title')).trim();
    void change(() => library.rename(entry.id, title), 'This manuscript could not be renamed.');
  }

  function search(value: string) {
    setQuery(value);
    if (!value) void refresh('');
  }

  // Escape leaves the small step first. Pressed again, it closes the panel.
  function stepBack(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.nativeEvent.isComposing || !(active || query)) return;
    event.preventDefault();
    if (active) step(undefined);
    else search('');
  }

  return <div className="archive" ref={panel} tabIndex={-1} onKeyDown={stepBack}
    onMouseDown={(event) => { if (!(event.target instanceof HTMLInputElement)) keepEditorFocus(event); }}>
    <div className="library-heading">
      <strong>{setAside ? 'Recently deleted' : 'Archive'}</strong>
      {setAside
        ? <button type="button" className="review-link" onClick={() => turnTo(false)}>Back to Archive</button>
        : <button type="button" className="review-link" data-primary
          onClick={() => void attempt(() => library.begin(), 'A new manuscript could not be started.')}>New manuscript</button>}
    </div>
    <input className="archive-field" type="text" data-archive="search" dir="auto" aria-label="Search titles and words"
      placeholder="Search titles and words" spellCheck={false} value={query} onChange={(event) => search(event.currentTarget.value)} />
    {!setAside && <div className="archive-order" role="group" aria-label="Sort by">
      {orders.map(({ id, name }) => <button type="button" className="review-link" key={id} aria-pressed={order === id}
        onClick={() => { setOrder(id); library.remember({ archiveOrder: id }); }}>{name}</button>)}
    </div>}
    {problem && <p role="alert">{problem}</p>}
    {entries && !entries.length && <p>{query ? 'No manuscript holds those words.'
      : setAside ? 'Nothing is waiting here.' : 'Your manuscripts will gather here once you begin writing.'}</p>}
    <ul>
      {entries?.map((entry) => <li key={entry.id} data-current={entry.id === current || undefined}>
        {active?.id === entry.id && active.action === 'delete' ? <div className="archive-confirm" role="group" aria-label={`Delete ${nameOf(entry)}`}>
          <span>{setAside ? 'Move to the Recycle Bin?' : 'Move to Recently deleted?'}</span>
          <button type="button" className="review-link" autoFocus={document.activeElement === panel.current}
            onClick={() => step(undefined)}>Keep</button>
          <button type="button" className="review-link" onClick={() => void change(
            () => setAside ? library.trash(entry.id) : library.discard(entry.id), 'This manuscript could not be moved.')}>Move</button>
        </div> : active?.id === entry.id ? <form className="archive-confirm" onSubmit={(event) => rename(event, entry)}>
          <input className="archive-field" type="text" name="title" dir="auto" aria-label={`New title for ${nameOf(entry)}`}
            placeholder="Untitled" defaultValue={entry.title} autoFocus onFocus={(event) => event.currentTarget.select()} />
          <button type="submit" className="review-link">Rename</button>
        </form> : <>
          {setAside ? <div className="archive-open">
            <span dir="auto">{nameOf(entry)}</span>
            <small>Last changed {dateFormat.format(entry.updatedAt)}</small>
          </div> : <button type="button" className="archive-open" aria-current={entry.id === current || undefined}
            onClick={() => void attempt(() => library.reopen(entry.id), 'This manuscript could not be opened.')}>
            <span dir="auto">{nameOf(entry)}</span>
            <small>{entry.id === current ? 'Open now' : dateFormat.format(entry[order])}</small>
          </button>}
          {setAside
            ? <button type="button" className="review-link archive-restore" aria-label={`Restore ${nameOf(entry)}`}
              onClick={() => void change(() => library.restore(entry.id), 'This manuscript could not be restored.')}>Restore</button>
            : <button type="button" className="archive-action archive-rename" aria-label={`Rename ${nameOf(entry)}`}
              onClick={() => step({ id: entry.id, action: 'rename' })}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 19 1-4L16.5 4.5l3 3L9 18Z" /></svg>
            </button>}
          <button type="button" className="archive-action archive-delete" aria-label={`Delete ${nameOf(entry)}`}
            onClick={() => step({ id: entry.id, action: 'delete' })}><span aria-hidden="true">×</span></button>
        </>}
      </li>)}
    </ul>
    {!setAside && <div className="archive-foot">
      <button type="button" className="review-link" data-quiet data-archive="backup" onClick={() => void backUp()}>Back up all writings…</button>
      {Boolean(listing?.deleted.length) && <button type="button" className="review-link archive-aside" data-quiet
        onClick={() => turnTo(true)}>Recently deleted ({listing!.deleted.length})</button>}
    </div>}
    {notice && <p role="status">{notice}</p>}
    {Boolean(listing?.unreadable) && <p>{listing!.unreadable === 1
      ? 'One file could not be read. It has been left untouched.'
      : `${listing!.unreadable} files could not be read. They have been left untouched.`}</p>}
  </div>;
}

/** A quiet answer to Ctrl+S, shown even while the toolbar recedes. */
export function SaveNote({ library, hidden }: { library: ManuscriptLibrary; hidden: boolean }) {
  const { confirmed } = useSaveState(library);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (!confirmed) return;
    setShown(true);
    const timer = window.setTimeout(() => setShown(false), 1800);
    return () => { window.clearTimeout(timer); setShown(false); };
  }, [confirmed]);

  const visible = shown && !hidden;
  return <span className="save-note" role="status" data-shown={visible || undefined}>{visible ? 'Saved' : ''}</span>;
}

export function SavePanel({ library, open, keepEditorFocus }: Props) {
  const { kind, savedAt } = useSaveState(library);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!open) return;
    setNotice('');
    void library.save(); // Pressing the Save icon saves
  }, [open]);

  function exportAs(format: ExportFormat) {
    setNotice('');
    library.export(format).then((done) => setNotice(done ? 'Exported.' : ''), () => setNotice('The export could not be written.'));
  }

  const status = {
    blank: 'Polaris saves as you write.',
    pending: 'Saving…',
    saved: savedAt ? `Saved ${dateFormat.format(savedAt)}` : 'Saved',
    failed: 'Not saved. Your words are still here, and Polaris will keep trying.',
  }[kind];

  return <div className="save-panel" tabIndex={-1} onMouseDown={keepEditorFocus}>
    <strong>Save</strong>
    <p role="status" data-save-state={kind}>{status}</p>
    <div className="library-actions">
      <button type="button" className="review-link" data-primary onClick={() => void library.save()}>Save now</button>
    </div>
    <div className="library-actions" role="group" aria-label="Export">
      <button type="button" className="review-link" data-export="txt" onClick={() => exportAs('txt')}>Export as text…</button>
      <button type="button" className="review-link" data-export="md" onClick={() => exportAs('md')}>Export as Markdown…</button>
    </div>
    {notice && <p role="status">{notice}</p>}
  </div>;
}
