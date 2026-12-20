import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore, type CSSProperties, type KeyboardEvent } from 'react';
import type { Design } from '../library/design';
import type { ManuscriptLibrary } from '../library/ManuscriptLibrary';
import { cover } from '../writing/canvas/pictures';
import { titles } from '../writing/canvas/SceneGallery';
import type { ManuscriptDraft } from '../writing/draft';
import { findWords } from '../writing/notes/findWords';
import { NotesDock } from '../writing/notes/NotesDock';
import { arriveFromCover, turnPage } from '../writing/turnPage';
import { Ornament } from './Ornament';
import './article.css';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' });
const numberFormat = new Intl.NumberFormat();
const wordsPerMinute = 220;

/** Blank lines separate passages, and every other line break is the writer's own. Long lines without any blank ones are paragraphs too. */
export function passages(body: string) {
  const text = body.replace(/^\s*\n/, '').trimEnd();
  const blocks = text.split(/\n(?:[^\S\n]*\n)+/);
  const lines = text.split('\n');
  return blocks.length === 1 && text.length / lines.length > 90 ? lines : blocks;
}

function measure(body: string) {
  let words = 0;
  for (const segment of new Intl.Segmenter(undefined, { granularity: 'word' }).segment(body)) if (segment.isWordLike) words++;
  return `${numberFormat.format(words)} ${words === 1 ? 'word' : 'words'} · ${Math.max(1, Math.round(words / wordsPerMinute))} min read`;
}

/** A finished piece, read as an article. Each scene has its own arrangement, not only its own picture. */
export function ArticleView({ library, draft, finished }: { library: ManuscriptLibrary; draft: ManuscriptDraft; finished: { at: number; design: Design } }) {
  const { scene, atmosphere, typography } = finished.design;
  const view = useRef<HTMLElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const notes = useSyncExternalStore(library.subscribe, library.noteList);
  const { body } = draft;
  const parts = useMemo(() => passages(body), [body]);
  const measured = useMemo(() => measure(body), [body]);
  const art = scene ? cover(scene) : undefined;

  useLayoutEffect(() => arriveFromCover(view.current!), []);
  useEffect(() => { view.current?.focus({ preventScroll: true }); }, []);

  // Words with a note beside them carry a thin line. Only the line is drawn; the text itself is untouched.
  useEffect(() => {
    const ranges = notes.filter(({ quote }) => quote).flatMap(({ quote }) => findWords(text.current!, quote) ?? []);
    if (ranges.length) CSS.highlights.set('noted', new Highlight(...ranges));
    return () => { CSS.highlights.delete('noted'); };
  }, [notes, parts]);

  function leaveOnEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.defaultPrevented || event.nativeEvent.isComposing) return;
    event.preventDefault();
    turnPage(() => library.write());
  }

  return <article className="article-view" data-writing-scrollport data-dress={scene ?? 'plain'} data-swatch={atmosphere} data-typography={typography.preset}
    data-art={art ? '' : undefined} style={{ '--text-scale': typography.textSize / 100 } as CSSProperties} ref={view} tabIndex={-1}
    aria-label={draft.title.trim() || 'Untitled'} onKeyDown={leaveOnEscape}>
    <nav className="article-bar" aria-label="Article">
      <button type="button" data-article="archive" onClick={() => turnPage(() => library.write(true))}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6" /></svg>Archive</button>
      <button type="button" data-article="edit" onClick={() => turnPage(() => library.write())}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 19 1-4L16.5 4.5l3 3L9 18Z" /></svg>Edit</button>
    </nav>
    <NotesDock library={library} words={() => text.current} leave={() => view.current?.focus({ preventScroll: true })} />
    <header className="article-head">
      {art && <div className="article-art"><img src={art} alt="" draggable={false} /></div>}
      <div className="article-title">
        <Ornament scene={scene} />
        <h1 dir="auto">{draft.title.trim() || 'Untitled'}</h1>
        <p>{measured}</p>
      </div>
    </header>
    <div className="article-body" ref={text} data-lead={/^\p{Script=Latin}/u.test(parts[0] ?? '') || undefined}>
      {parts.map((part, index) => <p dir="auto" key={index}>{part}</p>)}
    </div>
    <footer className="article-foot">
      <Ornament scene={scene} />
      <p>Finished {dateFormat.format(finished.at)}{scene && <> · Written in {titles[scene]}</>}</p>
    </footer>
  </article>;
}
