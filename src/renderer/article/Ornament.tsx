import type { Design } from '../library/design';

const drawings: Record<NonNullable<Design['scene']> | 'plain', React.ReactNode> = {
  // A maple leaf
  autumn: <><path d="M24 43V29m0 0-9 4 1.5-5.5L6 25l4-3-5-7 7 1.5 1-4 6 7-1.5-11 3.5 2.5L24 4l3 7 3.5-2.5L29 19.5l6-7 1 4 7-1.5-5 7 4 3-10.5 2.5L33 33Z" /><path d="M24 29V13M24 29l-9-9M24 29l9-9" opacity=".5" /></>,
  // A peak and its reflection in still water
  valley: <><path d="m6 26 11-15 6 8 5-6 14 13" /><path d="M4 31c5-2.5 8 2.5 13 0s8-2.5 13 0 8 2.5 14 0M11 37c4-2 7 2 11 0s7-2 11 0 4 1 5 .5" /><path d="M18 43c4-1.5 8 1.5 12 0" opacity=".6" /></>,
  // A snow crystal
  winter: <g>{[0, 60, 120].map((turn) => <path key={turn} transform={`rotate(${turn} 24 24)`} d="M24 5v38M19 9l5 5 5-5M19 39l5-5 5 5M21 17l3 3 3-3M21 31l3-3 3 3" />)}</g>,
  // The moon over the water
  night: <><circle cx="24" cy="17" r="8" /><path d="M5 31h38M13 36h22M18 41h12" /><path d="M24 4V2M38 17h2M8 17h2" opacity=".6" /></>,
  // A street lamp on the embankment
  city: <><path d="M24 44V21M19 44h10M20 21h8l2-10H18ZM17 11h14l-7-6Z" /><path d="M24 14v3M11 14H7m4.5-6L8 6m29 8h4m-4.5-6L40 6" opacity=".6" /></>,
  // The north star
  plain: <><path d="M24 4c1 13 7 19 20 20-13 1-19 7-20 20-1-13-7-19-20-20 13-1 19-7 20-20Z" /><circle cx="24" cy="24" r="2" /></>,
};

/** A small drawing for each scene. It needs no painting, so every copy of Polaris has it. */
export function Ornament({ scene }: { scene: Design['scene'] }) {
  return <svg className="ornament" viewBox="0 0 48 48" aria-hidden="true">{drawings[scene ?? 'plain']}</svg>;
}
