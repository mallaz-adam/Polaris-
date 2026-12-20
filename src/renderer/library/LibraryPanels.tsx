import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent, type MouseEvent } from 'react';
import type { ArchiveEntry, ArchiveListing, ExportFormat } from '../../shared/library-types.cjs';
import { Ornament } from '../article/Ornament';
import { preview } from '../writing/canvas/pictures';
import { titles } from '../writing/canvas/SceneGallery';
import { carryCover } from '../writing/turnPage';
import { designOf, readDesign, sameDesign, type Design } from './design';
import type { ManuscriptLibrary } from './ManuscriptLibrary';
import type { ArchiveOrder } from './preferences';
import './library.css';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const dayFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const dressOf = ({ scene }: Design) => scene ? titles[scene] : 'a plain page';
const nameOf = ({ title, excerpt }: ArchiveEntry) => title || excerpt.split('\n')[0] || 'Untitled';

export function useSaveState(library: ManuscriptLibrary) {
  return useSyncExternalStore(library.subscribe, library.saveState);
}

type Props = { library: ManuscriptLibrary; open: boolean; keepEditorFocus: (event: MouseEvent) => void };

/** A finished piece shows its scene. A draft shows its first words on its own paper. */
function Cover({ design, excerpt }: { design: Design; excerpt?: string }) {
  const picture = excerpt === undefined && design.scene ? preview(design.scene) : undefined;
  return <i className="cover" data-swatch={design.atmosphere} aria-hidden="true">
    {picture ? <img src={picture} alt="" draggable={false} /> : excerpt === undefined ? <Ornament scene={design.scene} /> : <i dir="auto">{excerpt}</i>}
  </i>;
}

type Shelf = 'all' | 'drafts' | 'finished';
const shelves: { id: Shelf; name: string }[] = [{ id: 'all', name: 'All' }, { id: 'drafts', name: 'Drafts' }, { id: 'finished', name: 'Finished' }];
const orders: { id: ArchiveOrder; name: string }[] = [
  { id: 'updatedAt', name: 'Last changed' },
  { id: 'createdAt', name: 'Created' },
];

export function ArchivePanel({ library, open, keepEditorFocus }: Props) {
  const [listing, setListing] = useState<ArchiveListing>();
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState(library.preferences.archiveOrder);
  const [shelf, setShelf] = useState<Shelf>('all');
  const [setAside, showSetAside] = useState(false);
  const [active, setActive] = useState<{ id: string; action: 'delete' | 'rename' }>();
  const [problem, setProblem] = useState('');
  const [notice, setNotice] = useState('');
  const panel = useRef<HTMLDivElement>(null);
  const request = useRef(0);
  const current = library.draft().id;
  const entries = setAside ? listing?.deleted : listing && listing.entries
    .filter(({ finishedAt }) => shelf === 'all' || (finishedAt !== null) === (shelf === 'finished'))
    .sort((a, b) => b[order] - a[order]);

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
    setShelf('all');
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

  async function bringBack() {
    setNotice('');
    await attempt(async () => {
      const added = await library.bringBack();
      if (added !== null) setNotice(added ? `${added} ${added === 1 ? 'writing' : 'writings'} brought back.` : 'Everything in that backup is already here.');
    }, 'That file could not be read as a Polaris backup. Nothing was changed.');
    await refresh();
  }

  function meta(entry: ArchiveEntry) {
    const notes = entry.notes ? ` · ${entry.notes} ${entry.notes === 1 ? 'note' : 'notes'}` : '';
    if (entry.id === current) return `Open now${notes}`;
    return (entry.finishedAt === null ? dateFormat.format(entry[order]) : `Finished ${dayFormat.format(entry.finishedAt)}`) + notes;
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
    <input className="archive-field" type="text" data-archive="search" dir="auto" aria-label="Search titles, words and notes"
      placeholder="Search titles, words and notes" spellCheck={false} value={query} onChange={(event) => search(event.currentTarget.value)} />
    {!setAside && <div className="archive-sorting">
      <div className="archive-shelves" role="group" aria-label="Show">
        {shelves.map(({ id, name }) => <button type="button" key={id} aria-pressed={shelf === id} onClick={() => setShelf(id)}>{name}</button>)}
      </div>
      <div className="archive-order" role="group" aria-label="Sort by">
      {orders.map(({ id, name }) => <button type="button" className="review-link" key={id} aria-pressed={order === id}
        onClick={() => { setOrder(id); library.remember({ archiveOrder: id }); }}>{name}</button>)}
      </div>
    </div>}
    {problem && <p role="alert">{problem}</p>}
    {entries && !entries.length && <p>{query ? 'No manuscript holds those words.'
      : setAside ? 'Nothing is waiting here.'
      : shelf === 'finished' ? 'Finished pieces will stand here. Finish one under Save.' : 'Your manuscripts will gather here once you begin writing.'}</p>}
    <ul>
      {entries?.map((entry) => <li key={entry.id} data-current={entry.id === current || undefined} data-finished={entry.finishedAt !== null || undefined}>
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
            <Cover design={readDesign(entry.design ?? entry)} excerpt={entry.finishedAt === null ? entry.excerpt : undefined} />
            <span dir="auto">{nameOf(entry)}</span>
            <small>Last changed {dateFormat.format(entry.updatedAt)}</small>
          </div> : <button type="button" className="archive-open" aria-current={entry.id === current || undefined}
            onClick={(event) => {
              carryCover(event.currentTarget);
              void attempt(() => library.reopen(entry.id), 'This manuscript could not be opened.');
            }}>
            <Cover design={readDesign(entry.design ?? entry)} excerpt={entry.finishedAt === null ? entry.excerpt : undefined} />
            <span dir="auto">{nameOf(entry)}</span>
            <small>{meta(entry)}</small>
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
      <button type="button" className="review-link" data-quiet data-archive="bring-back" onClick={() => void bringBack()}>Bring back a backup…</button>
      {Boolean(listing?.deleted.length) && <button type="button" className="review-link archive-aside" data-quiet
        onClick={() => turnTo(true)}>Recently deleted ({listing!.deleted.length})</button>}
    </div>}
    {notice && <p role="status">{notice}</p>}
    {listing?.recovered && <p role="alert">{listing.recovered === 'empty'
      ? 'The library file was damaged and no copy was found. The damaged file has been kept.'
      : `The library file was damaged, so Polaris returned to its copy of ${dayFormat.format(new Date(`${listing.recovered}T12:00`))}. The damaged file has been kept.`}</p>}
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
  const [withNotes, setWithNotes] = useState(false);
  const notes = useSyncExternalStore(library.subscribe, library.noteList);
  const draft = library.draft();
  const design = designOf(draft);
  const { finished } = draft;

  async function act(action: () => Promise<unknown>) {
    setNotice('');
    try {
      if (await action() === false) setNotice(kind === 'blank' ? 'Write a few words first.' : 'Your words could not be saved yet, so it is not finished.');
    } catch {
      setNotice('That could not be done. Your words are safe on the page.');
    }
  }

  useEffect(() => {
    if (!open) return;
    setNotice('');
    void library.save(); // Pressing the Save icon saves
  }, [open]);

  function exportAs(format: ExportFormat) {
    setNotice('');
    library.export(format, withNotes).then((done) => setNotice(done ? 'Exported.' : ''), () => setNotice('The export could not be written.'));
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
      <button type="button" className="review-link" onClick={() => void library.save()}>Save now</button>
    </div>
    <section className="finish" data-finished={finished && ''}>
      <Cover design={finished?.design ?? design} />
      <div>
        <strong>{finished ? `Finished ${dayFormat.format(finished.at)}` : 'Finish this writing'}</strong>
        <p>{finished ? `Dressed in ${dressOf(finished.design)}. Anything you change here also appears there.`
          : `Keep it in your Archive as an article, dressed in ${dressOf(design)}. You can still change it later.`}</p>
      </div>
      <div className="library-actions">
        {finished ? <>
          <button type="button" className="review-link" data-primary data-finish="read" onClick={(event) => { carryCover(event.currentTarget.closest<HTMLElement>('.finish')!); library.read(); }}>Read it</button>
          {!sameDesign(finished.design, design) && <button type="button" className="review-link" data-finish="again" onClick={() => void act(() => library.finish())}>Use its current look</button>}
          <button type="button" className="review-link" data-quiet data-finish="undo" onClick={() => void act(() => library.returnToDrafts())}>Return to drafts</button>
        </> : <button type="button" className="review-link" data-primary data-finish="finish" onClick={(event) => { carryCover(event.currentTarget.closest<HTMLElement>('.finish')!); void act(() => library.finish()); }}>Finish and read it</button>}
      </div>
    </section>
    <div className="library-actions" role="group" aria-label="Export">
      <button type="button" className="review-link" data-export="txt" onClick={() => exportAs('txt')}>Export as text…</button>
      <button type="button" className="review-link" data-export="md" onClick={() => exportAs('md')}>Export as Markdown…</button>
    </div>
    {notes.some((note) => note.body.trim()) && <label className="room-spelling-toggle">
      <input type="checkbox" checked={withNotes} onChange={(event) => setWithNotes(event.currentTarget.checked)} />
      <span>Include my notes<small>They stay out of exports otherwise</small></span>
    </label>}
    {notice && <p role="status">{notice}</p>}
  </div>;
}
