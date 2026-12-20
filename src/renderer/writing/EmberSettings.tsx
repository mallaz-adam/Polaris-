import { createContext, useContext, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { defaultCursor as defaults, type CursorSettings } from '../library/preferences';
import './ember.css';

const CursorContext = createContext({ value: defaults, change: (_next: typeof defaults) => {} });

function retainInsertion(event: MouseEvent) {
  if (document.activeElement?.matches('.manuscript-field')) event.preventDefault();
}
const choices = {
  shape: ['Classic', 'Veil', 'Fan'],
  movement: ['Immediate', 'Fixed', 'Adaptive'],
  lineReturn: ['Precision', 'Dissolve', 'Literary Return'],
} as const;
type Options = { [K in keyof typeof choices]: typeof choices[K][number] };
export const initialStudy: Options & Record<'opacity' | 'light' | 'offset' | 'timing' | 'extent', number> = {
  opacity: 65, light: 28, offset: -4, timing: 65, extent: 20,
  shape: 'Classic', movement: 'Fixed', lineReturn: 'Precision',
};
export const StudyContext = createContext<typeof initialStudy | null>(null);

export function CursorPreferences({ children, initial, onChange }: {
  children: ReactNode;
  initial: CursorSettings;
  onChange: (value: CursorSettings) => void;
}) {
  const [value, setValue] = useState(initial);
  const change = (next: CursorSettings) => {
    setValue(next);
    onChange(next);
  };
  return <CursorContext.Provider value={{ value, change }}>{children}</CursorContext.Provider>;
}

export function useEmber() {
  const { value } = useContext(CursorContext);
  const study = useContext(StudyContext);
  return { ...initialStudy, ...value, ...study };
}

export function CursorControls({ onCarriage }: { onCarriage?: () => void }) {
  const { value, change } = useContext(CursorContext);
  return <div className="cursor-options">
    <div role="group" aria-label="Writing cursor" className="segmented"
      onMouseDown={retainInsertion}>
      {(['Amber Ember', 'Native Caret', 'Typewriter'] as const).map((label) => {
        const native = label === 'Native Caret';
        const carriage = label === 'Typewriter';
        return <button type="button" key={label} aria-pressed={native ? value.native : !value.native && value.carriage === carriage}
          onClick={() => {
            change({ ...value, native, carriage });
            if (carriage) onCarriage?.();
          }}><span className="cursor-sample" data-cursor={label} aria-hidden="true" />{label}</button>;
      })}
    </div>
    <button type="button" className="review-link" data-quiet aria-label="Reset cursor" onMouseDown={retainInsertion} onClick={() => change({ ...defaults, focus: value.focus })}>Reset</button>
    {!value.native && <label>Illumination
      <input type="range" min="0" max="50" value={value.light} style={{ '--filled': value.light * 2 + '%' } as CSSProperties}
        onChange={e => change({ ...value, light: e.currentTarget.valueAsNumber })} />
      {value.light}%
    </label>}
  </div>;
}

/** Earlier lines rest while new ones are written. */
export function FocusOption() {
  const { value, change } = useContext(CursorContext);
  return <label className="room-spelling-toggle" data-option="focus" onMouseDown={retainInsertion}>
    <input type="checkbox" checked={value.focus} onChange={(event) => change({ ...value, focus: event.currentTarget.checked })} />
    <span>Soft focus<small>Earlier lines rest while you write</small></span>
  </label>;
}

const studies = [
  { name: 'A · Translucent', opacity: 56, light: 22 },
  { name: 'B · Warmth', opacity: 63, light: 35 },
  { name: 'C · Minimal', opacity: 68, light: 4 },
  { name: 'D · Signature', opacity: 59, light: 29, signature: true },
];
const ranges = [
  ['opacity', 40, 85, '%'], ['light', 0, 50, '%'], ['extent', 12, 54, 'px'],
  ['offset', -8, 4, 'px'], ['timing', 0, 100, 'ms'],
] as const;

export function EmberStudio({ value, change }: { value: typeof initialStudy; change: (v: typeof initialStudy) => void }) {
  const resume = useRef<(() => void) | null>(null);
  function rememberEditor() {
    const field = document.activeElement;
    const selection = document.getSelection();
    resume.current = null;
    if (!(field instanceof HTMLElement) || !field.matches('.manuscript-field') ||
        !selection?.anchorNode || !selection.focusNode || !field.contains(selection.focusNode)) return;
    const { anchorNode, anchorOffset, focusNode, focusOffset } = selection;
    resume.current = () => {
      field.focus({ preventScroll: true });
      selection.setBaseAndExtent(anchorNode, anchorOffset, focusNode, focusOffset);
    };
  }
  return <div className="writing-review-tools ember-studio">
    <div className="segmented" role="group" aria-label="Ember refinements" onMouseDown={retainInsertion}>
      {studies.map(({ name, opacity, light, signature }) => {
        const shape = signature ? 'Veil' : 'Classic';
        return <button type="button" key={name}
          aria-pressed={value.opacity === opacity && value.light === light && value.shape === shape}
          onClick={() => change({ ...value, opacity, light, shape, extent: signature ? 38 : 20 })}>{name}</button>;
      })}
      <button type="button" onClick={() => change(initialStudy)}>Reset</button>
    </div>
    {(Object.keys(choices) as (keyof Options)[]).map(key =>
      <div key={key} className="segmented" role="group" aria-label={key === 'lineReturn' ? 'Line return' : key}
        onMouseDown={retainInsertion}>
        {choices[key].map(option => <button key={option} type="button" aria-pressed={value[key] === option}
          onClick={() => change({ ...value, [key]: option })}>{option}</button>)}
      </div>)}
    {ranges.map(([key, min, max, unit]) => (key !== 'timing' || value.movement === 'Fixed') && <label key={key}>{key}
      <input type="range" min={min} max={max} value={value[key]}
        onPointerDown={rememberEditor} onPointerUp={() => { resume.current?.(); resume.current = null; }}
        onChange={e => change({ ...value, [key]: e.currentTarget.valueAsNumber })} />
      {value[key]}{unit}
    </label>)}
  </div>;
}
