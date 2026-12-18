import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent } from 'react';
import type { ArchiveEntry, ArchiveListing } from '../../shared/library-types.cjs';
import type { ManuscriptLibrary } from './ManuscriptLibrary';
import './library.css';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const nameOf = ({ title, excerpt }: ArchiveEntry) => title || excerpt.split('\n')[0] || 'Untitled';

export function useSaveState(library: ManuscriptLibrary) {
  return useSyncExternalStore(library.subscribe, library.saveState);
}

type Props = { library: ManuscriptLibrary; open: boolean; keepEditorFocus: (event: MouseEvent) => void };

export function ArchivePanel({ library, open, keepEditorFocus }: Props) {
  const [listing, setListing] = useState<ArchiveListing>();
  const [confirming, setConfirming] = useState<string>();
  const [problem, setProblem] = useState('');
  const panel = useRef<HTMLDivElement>(null);
  const current = library.draft().id;

  async function refresh() {
    try {
      setListing(await library.list());
    } catch {
      setProblem('The archive could not be read.');
    }
  }

  useEffect(() => {
    setConfirming(undefined);
    if (!open) return;
    setProblem('');
    void refresh();
  }, [open]);

  async function attempt(action: () => Promise<unknown>, message: string) {
    setProblem('');
    try {
      if (await action() === false) setProblem('Your current manuscript could not be saved, so it stays open.');
    } catch {
      setProblem(message);
    }
  }

  async function discard(id: string) {
    // The focused button is about to disappear. Losing focus would close the panel.
    if (panel.current?.contains(document.activeElement)) panel.current.focus();
    setConfirming(undefined);
    await attempt(() => library.discard(id), 'This manuscript could not be moved to the Recycle Bin.');
    await refresh();
  }

  return <div className="archive" ref={panel} tabIndex={-1} onMouseDown={keepEditorFocus}>
    <div className="library-heading">
      <strong>Archive</strong>
      <button type="button" className="review-link"
        onClick={() => void attempt(() => library.begin(), 'A new manuscript could not be started.')}>New manuscript</button>
    </div>
    {problem && <p role="alert">{problem}</p>}
    {listing && !listing.entries.length && <p>Your manuscripts will gather here once you begin writing.</p>}
    <ul>
      {listing?.entries.map((entry) => <li key={entry.id} data-current={entry.id === current || undefined}>
        {confirming === entry.id ? <div className="archive-confirm" role="group" aria-label={`Delete ${nameOf(entry)}`}>
          <span>Move to the Recycle Bin?</span>
          <button type="button" className="review-link" autoFocus={document.activeElement === panel.current}
            onClick={() => setConfirming(undefined)}>Keep</button>
          <button type="button" className="review-link" onClick={() => void discard(entry.id)}>Move</button>
        </div> : <>
          <button type="button" className="archive-open" aria-current={entry.id === current || undefined}
            onClick={() => void attempt(() => library.reopen(entry.id), 'This manuscript could not be opened.')}>
            <span dir="auto">{nameOf(entry)}</span>
            <small>{entry.id === current ? 'Open now' : dateFormat.format(entry.updatedAt)}</small>
          </button>
          <button type="button" className="archive-delete" aria-label={`Delete ${nameOf(entry)}`} onClick={() => {
            if (panel.current?.contains(document.activeElement)) panel.current.focus();
            setConfirming(entry.id);
          }}><span aria-hidden="true">×</span></button>
        </>}
      </li>)}
    </ul>
    {Boolean(listing?.unreadable) && <p>{listing!.unreadable === 1
      ? 'One file could not be read. It has been left untouched.'
      : `${listing!.unreadable} files could not be read. They have been left untouched.`}</p>}
  </div>;
}

export function SavePanel({ library, open, keepEditorFocus }: Props) {
  const { kind, savedAt } = useSaveState(library);
  const [notice, setNotice] = useState('');

  useEffect(() => { if (open) setNotice(''); }, [open]);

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
      <button type="button" className="review-link" onClick={() => {
        setNotice('');
        library.exportText().then((done) => setNotice(done ? 'Exported.' : ''), () => setNotice('The export could not be written.'));
      }}>Export as text…</button>
    </div>
    {notice && <p role="status">{notice}</p>}
  </div>;
}
