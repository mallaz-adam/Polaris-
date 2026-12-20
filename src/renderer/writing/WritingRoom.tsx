import { flushSync } from 'react-dom';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type MouseEvent, type RefObject } from 'react';
import type { RoomStudy } from './manuscripts';
import { atmospheres, typographyPresets, type Atmosphere, type ManuscriptDraft, type Typography } from './draft';
import { useTypography } from './typography';
import { ManuscriptEditor } from './ManuscriptEditor';
import { ControlPanel } from './ControlPanel';
import { AppearanceTabs } from './AppearanceTabs';
import { useWritingChrome, type InteractionState } from './useWritingChrome';
import './interaction.css';
import './writing-room.css';
import './typography.css';
import './atmospheres.css';
import { ArchivePanel, SaveNote, SavePanel, useSaveState } from '../library/LibraryPanels';
import type { ManuscriptLibrary } from '../library/ManuscriptLibrary';
import { CursorControls, FocusOption } from './EmberSettings';
import { RoomLight } from './RoomLight';
import { PaintingOptions, type CanvasChoice } from './canvas/SceneGallery';
import { NotesDock } from './notes/NotesDock';
import { Welcome } from './Welcome';
import { WritingSoundControls } from './sound/WritingSound';
import './interface.css';

const tools = [
  { id: 'appearance', name: 'Appearance', note: 'Scenes, text, cursor and sound.' },
  { id: 'archive', name: 'Archive', note: 'Your drafts and finished pieces.' },
  { id: 'save', name: 'Save', note: 'Saving, finishing and export.' },
] as const;

type RoomTool = typeof tools[number]['id'];

function ToolIcon({ tool }: { tool: RoomTool }) {
  const paths = {
    appearance: <>
      <path d="M12 4.6a7.4 7.4 0 0 1 0 14.8Z" fill="currentColor" fillOpacity=".24" stroke="none" />
      <circle cx="12" cy="12" r="7.4" />
      <path d="M12 4.6v14.8" />
    </>,
    archive: <><path d="M5.5 9.4v8.1a1.3 1.3 0 0 0 1.3 1.3h10.4a1.3 1.3 0 0 0 1.3-1.3V9.4" /><rect x="4.5" y="5.2" width="15" height="4.2" rx="1" /><path d="M10 13.2h4" /></>,
    save: <><path d="M5 6.4A1.4 1.4 0 0 1 6.4 5h9.9l2.7 2.7v9.9a1.4 1.4 0 0 1-1.4 1.4H6.4A1.4 1.4 0 0 1 5 17.6Z" /><path d="M8.9 5v4.5h6.2V5m.85 14v-5.3h-7.9V19" /></>,
  };

  return <svg viewBox="0 0 24 24" aria-hidden="true">{paths[tool]}</svg>;
}

function keepEditorFocus(event: MouseEvent) {
  if (event.button === 0 && document.activeElement?.matches('.manuscript-field')) event.preventDefault();
}

type TypographyControls = {
  typography: Typography;
  changeTypography: (value: Typography) => void;
  allowStudy: boolean;
};

function TypographyOptions({ typography, changeTypography, allowStudy }: TypographyControls) {
  const { preset, textSize } = typography;
  const options = allowStudy
    ? [...typographyPresets, { id: 'study', name: 'Layout study', family: 'Original' } as const]
    : typographyPresets;
  const resize = (size: number) => changeTypography({ preset, textSize: size });
  return (
    <div className="type-options" onMouseDown={keepEditorFocus}>
      <div role="group" aria-label="Typography">
        {options.map(({ id, name, family }) => (
          <button key={id} type="button" className="type-choice" data-preset={id}
            aria-pressed={preset === id} aria-label={name}
            onClick={() => changeTypography({ preset: id, textSize })}>
            <span>{name}</span><small>{family}</small>
          </button>
        ))}
      </div>
      <div className="text-size" role="group" aria-label="Text size">
        <span>Text size</span>
        <button type="button" aria-label="Decrease text size" disabled={textSize <= 80} onClick={() => resize(textSize - 5)}>−</button>
        <button type="button" aria-label="Reset text size" onClick={() => resize(100)}>{textSize}%</button>
        <button type="button" aria-label="Increase text size" disabled={textSize >= 150} onClick={() => resize(textSize + 5)}>+</button>
      </div>
    </div>
  );
}

/** The next look spreads from the chosen control like lamplight. Only its narrow edge is ever between two looks. */
function spread(change: () => void) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) return change();
  const from = document.querySelector('.atmospheres button:is(:hover, :focus-visible) [data-swatch], [data-tool="appearance"]')!.getBoundingClientRect();
  const [x, y] = [from.x + from.width / 2, from.y + from.height / 2];
  const { style } = document.documentElement;
  style.setProperty('--spread-x', `${x}px`);
  style.setProperty('--spread-y', `${y}px`);
  style.setProperty('--spread-reach', `${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px`);
  const transition = document.startViewTransition(() => flushSync(change));
  // A quicker second choice skips the first. That is expected.
  for (const step of [transition.ready, transition.finished]) step.catch(() => {});
}

function SaveAlert({ library }: { library: ManuscriptLibrary }) {
  const failed = useSaveState(library).kind === 'failed';
  return failed ? <span className="save-alert" role="alert" aria-label="Your latest words are not saved" /> : null;
}

const nowhere = () => () => {};

/** Returning from an article can ask for the Archive it came from. */
function useArchiveRequest(library: ManuscriptLibrary | undefined, show: () => void) {
  const request = useSyncExternalStore(library?.subscribe ?? nowhere, () => library?.place().archive ?? 0);
  const answered = useRef(request);
  useEffect(() => {
    if (request === answered.current) return;
    answered.current = request;
    show();
  }, [request]);
}

function RoomToolbar({ library, onReview, count, solitude, toggleSolitude, restoreEditorFocus, spellCheck, onSpellCheckChange, flow, onFlowChange, canvas,
  atmosphere, onAtmosphere, ...typeControls }: TypographyControls & {
  library?: ManuscriptLibrary;
  atmosphere: Atmosphere;
  onAtmosphere: (value: Atmosphere) => void;
  onReview?: () => void;
  count: RefObject<HTMLOutputElement | null>;
  solitude: boolean;
  toggleSolitude: () => void;
  restoreEditorFocus: () => boolean;
  spellCheck: boolean;
  onSpellCheckChange: (enabled: boolean) => void;
  flow: boolean;
  onFlowChange: (enabled: boolean) => void;
  canvas?: CanvasChoice;
}) {
  const [panel, setPanel] = useState<{ tool: RoomTool; open: boolean }>();
  const toolsRef = useRef<HTMLDivElement>(null);
  const focusAppearance = useRef(false);
  const active = panel?.open ? panel.tool : undefined;
  const current = tools.find((tool) => tool.id === panel?.tool);
  useArchiveRequest(library, () => setPanel({ tool: 'archive', open: true }));

  useLayoutEffect(() => {
    if (active === 'appearance' && focusAppearance.current) {
      toolsRef.current?.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]')?.focus({ preventScroll: true });
    }
    focusAppearance.current = false;
  }, [active]);

  useEffect(() => {
    if (solitude) setPanel((value) => value?.open ? { ...value, open: false } : value);
  }, [solitude]);

  useEffect(() => {
    function dismissOutside(event: PointerEvent) {
      if (active && event.target instanceof Node && !toolsRef.current?.contains(event.target)) {
        setPanel({ tool: active, open: false });
      }
    }

    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      if (active) {
        event.preventDefault();
        setPanel({ tool: active, open: false });
        if (!restoreEditorFocus()) {
          toolsRef.current?.querySelector<HTMLButtonElement>(`[data-tool="${active}"]`)?.focus();
        }
      } else if (solitude) {
        event.preventDefault();
        toggleSolitude();
      }
    }

    document.addEventListener('pointerdown', dismissOutside);
    document.addEventListener('keydown', dismissOnEscape);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside);
      document.removeEventListener('keydown', dismissOnEscape);
    };
  }, [active, solitude, restoreEditorFocus, toggleSolitude]);

  const star = <span className="north-star" data-concept="engraving" data-refinement="original" data-scale="small" aria-hidden="true" />;
  const starLabel = onReview ? 'Open writing room review' : solitude ? 'Leave Solitude' : 'Enter Solitude';

  return (
    <header className="room-toolbar" data-panel-open={Boolean(active)}>
      <button
        type="button" className={onReview ? 'room-icon room-star room-review-trigger room-chrome' : 'room-icon room-star room-chrome'}
        aria-label={starLabel} aria-pressed={onReview ? undefined : solitude}
        aria-keyshortcuts={onReview ? undefined : solitude ? 'F11 Escape' : 'F11'}
        onMouseDown={keepEditorFocus} onClick={onReview ?? toggleSolitude}
      >
        {star}
        <span className="room-tooltip" aria-hidden="true">
          {onReview ? 'Writing room review' : <>{starLabel} <kbd>{solitude ? 'Esc' : 'F11'}</kbd></>}
        </span>
      </button>
      <div
        className="room-tools" ref={toolsRef} role="group" aria-label="Writing room controls"
        onBlur={(event) => {
          if (active && !event.currentTarget.contains(event.relatedTarget)) setPanel({ tool: active, open: false });
        }}
      >
        <output className="room-word-count room-chrome" aria-live="off" ref={count} />
        {tools.map((tool) => (
          <button
            type="button" className="room-icon room-chrome" key={tool.id} data-tool={tool.id}
            aria-label={tool.name} aria-description={tool.note}
            aria-expanded={active === tool.id}
            aria-controls="room-tool-note" onMouseDown={keepEditorFocus}
            onClick={(event) => {
              focusAppearance.current = tool.id === 'appearance' && active !== tool.id
                && event.detail === 0 && event.currentTarget === document.activeElement;
              setPanel({ tool: tool.id, open: active !== tool.id });
              if (active === tool.id) restoreEditorFocus();
            }}
          >
            <ToolIcon tool={tool.id} />
            {tool.id === 'save' && library && <SaveAlert library={library} />}
            <span className="room-tooltip" aria-hidden="true">{tool.name}</span>
          </button>
        ))}
        {library && <SaveNote library={library} hidden={active === 'save'} />}
        <ControlPanel id="room-tool-note" open={Boolean(active)} anchor={panel?.tool}>
          {current && <>
            {current.id === 'appearance' ? <AppearanceTabs keepEditorFocus={keepEditorFocus} panels={{
              typography: <>
                <TypographyOptions {...typeControls} />
                <label className="room-spelling-toggle" data-option="spelling">
                  <input type="checkbox" checked={spellCheck} onChange={(event) => onSpellCheckChange(event.currentTarget.checked)} />
                  <span>Spelling marks<small>Underline words that may be misspelled</small></span>
                </label>
              </>,
              atmosphere: <>{canvas && <PaintingOptions {...canvas} />}<div className="page-color"><strong>Page color</strong><div className="atmospheres" role="group" aria-label="Atmosphere" onMouseDown={keepEditorFocus}>
                {atmospheres.map((id) => (
                  <button type="button" key={id} aria-pressed={atmosphere === id} onClick={() => onAtmosphere(id)}>
                    <span data-swatch={id} aria-hidden="true">Aa</span>
                    {id[0]!.toUpperCase() + id.slice(1)}
                  </button>
                ))}
              </div></div></>,
              instrument: <>
                {/* The machine is at its best when the paper moves and the line stays. */}
                <CursorControls onCarriage={() => onFlowChange(true)} />
                <label className="room-spelling-toggle" data-option="flow" onMouseDown={keepEditorFocus}>
                  <input type="checkbox" checked={flow} onChange={(event) => onFlowChange(event.currentTarget.checked)} />
                  <span>Typewriter Flow<small>Keep the line you write near the middle</small></span>
                </label>
                <FocusOption />
              </>,
              sound: <WritingSoundControls />,
            }} /> : !library ? <><strong>{current.name}</strong><span role="status">Review samples are temporary.</span></>
              : current.id === 'archive' ? <ArchivePanel library={library} open={active === 'archive'} keepEditorFocus={keepEditorFocus} />
                : <SavePanel library={library} open={active === 'save'} keepEditorFocus={keepEditorFocus} />}
          </>}
        </ControlPanel>
      </div>
    </header>
  );
}

export function WritingRoom({
  draft, library, study, grain = false, refined = false, diagnostic = false, showEmber = false, onReview, preview, clearPreview,
  spellCheck, onSpellCheckChange, flow, onFlowChange, canvas,
}: {
  draft: ManuscriptDraft;
  library?: ManuscriptLibrary;
  study?: RoomStudy;
  grain?: boolean;
  refined?: boolean; // Phase 07.4 comparison, review only
  diagnostic?: boolean;
  showEmber?: boolean;
  onReview?: () => void;
  preview?: InteractionState;
  clearPreview?: () => void;
  spellCheck: boolean;
  onSpellCheckChange: (enabled: boolean) => void;
  flow: boolean;
  onFlowChange: (enabled: boolean) => void;
  canvas?: CanvasChoice;
}) {
  const { room, count, solitude, toggleSolitude, restoreEditorFocus } = useWritingChrome(draft, preview, clearPreview);
  const { typography, changeTypography } = useTypography(room, draft);
  const [atmosphere, setAtmosphere] = useState(draft.atmosphere);
  function chooseAtmosphere(value: Atmosphere) {
    draft.atmosphere = value;
    spread(() => setAtmosphere(draft.atmosphere));
    library?.remember({ atmosphere: value });
    library?.touch(false);
  }

  return (
    <section
      className="writing-room" ref={room} data-study={study ?? 'literary'} data-grain={grain || undefined} data-literary={refined ? 'refined' : undefined}
      data-atmosphere={atmosphere}
      data-typography={typography.preset} style={{ '--text-scale': typography.textSize / 100 } as CSSProperties}
      data-flow={flow || undefined} data-solitude={solitude || undefined} data-preview={preview} aria-label="Writing room"
    >
      <RoomLight room={room} />
      {library && <NotesDock library={library} words={() => room.current?.querySelector('.room-prose')} leave={restoreEditorFocus} />}
      <RoomToolbar library={library} onReview={onReview} count={count} solitude={solitude}
        atmosphere={atmosphere} onAtmosphere={chooseAtmosphere}
        typography={typography} changeTypography={(value) => {
          changeTypography(value);
          library?.remember({ typography: value });
          library?.touch(false);
        }} allowStudy={study !== undefined}
        toggleSolitude={toggleSolitude} restoreEditorFocus={restoreEditorFocus}
        spellCheck={spellCheck} onSpellCheckChange={onSpellCheckChange} flow={flow} onFlowChange={onFlowChange} canvas={canvas} />
      <ManuscriptEditor draft={draft} library={library} diagnostic={diagnostic} showEmber={showEmber} spellCheck={spellCheck} flow={flow} />
      {library && canvas && !onReview && <Welcome library={library} room={room} canvas={canvas} />}
    </section>
  );
}
