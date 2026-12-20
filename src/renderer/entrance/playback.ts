import { useSyncExternalStore } from 'react';

export const timings = [
  { id: 'swift', name: 'Swift', duration: 2400 },
  { id: 'balanced', name: 'Balanced', duration: 3400 },
  { id: 'contemplative', name: 'Contemplative', duration: 4200 },
] as const;

/** The pace Polaris opens with. */
export const opening = timings[2];

const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');

function subscribeToMotionPreference(notify: () => void) {
  motionPreference.addEventListener('change', notify);
  return () => motionPreference.removeEventListener('change', notify);
}

export function useReducedMotion() {
  return useSyncExternalStore(subscribeToMotionPreference, () => motionPreference.matches);
}

const settle = 'cubic-bezier(.22,.61,.36,1)';
const passage = 'cubic-bezier(.5,.05,.24,1)';

const layers = [
  { id: 'primary-star', from: .04, until: .2, turn: 0, scale: .55 },
  { id: 'secondary-rays', from: .09, until: .28, turn: -32, scale: .8 },
  { id: 'engraving-details', from: .14, until: .33, turn: 0, scale: 1 },
  { id: 'celestial-rings', from: .12, until: .38, turn: 46, scale: 1.09 },
  { id: 'decorative-marks', from: .18, until: .4, turn: -20, scale: 1.04 },
] as const;

/** Where the engraved star belongs once the room is open: its own button in the toolbar. */
function destination(camera: Element, arrival: HTMLElement) {
  const home = arrival.querySelector('.room-star .north-star')?.getBoundingClientRect();
  const now = camera.getBoundingClientRect();
  if (!home?.width || !now.width) return 'translate(0, 0) scale(.6)';
  const x = home.x + home.width / 2 - now.x - now.width / 2;
  const y = home.y + home.height / 2 - now.y - now.height / 2;
  return `translate(${x}px, ${y}px) scale(${home.width / now.width})`;
}

/**
 * The night turns around one star. The engraving finds its alignment, the name arrives along a rail, and the sky leaves its trails.
 * Then every trail gathers back into its star, Polaris goes to its place in the toolbar, and its light uncovers the page.
 */
export function animateEntrance(overlay: HTMLElement, arrival: HTMLElement, duration: number): Animation[] {
  const find = (selector: string) => overlay.querySelector(selector);
  const camera = find('.engraving-camera');
  const letters = [...overlay.querySelectorAll('.entrance-letter')];
  const engraving = layers.map((layer) => ({ ...layer, element: find(`#${layer.id}`) }));
  if (!camera || !letters.length || engraving.some((layer) => !layer.element)) return [];

  const reach = Math.hypot(arrival.clientWidth / 2, arrival.clientHeight * .55) + 160;
  const tracks: { element: Element | null; frames: Keyframe[] }[] = [
    {
      element: find('.entrance-light'),
      frames: [
        { offset: 0, opacity: 0, scale: .05, easing: settle },
        { offset: .3, opacity: .8, scale: .5, easing: 'ease-in-out' },
        { offset: .6, opacity: .9, scale: .62, easing: passage },
        { offset: .95, opacity: 0, scale: 1.5 },
        { offset: 1, opacity: 0, scale: 1.5 },
      ],
    },
    ...engraving.map(({ element, from, until, turn, scale }) => ({
      element,
      frames: [
        { offset: 0, opacity: 0, transform: `rotate(${turn}deg) scale(${scale})` },
        { offset: from, opacity: 0, transform: `rotate(${turn}deg) scale(${scale})`, easing: settle },
        { offset: until, opacity: 1, easing: settle },
        { offset: Math.min(.56, until + .16), transform: 'none' },
        { offset: 1, opacity: 1, transform: 'none' },
      ],
    })),
    {
      element: camera,
      frames: [
        { offset: 0, transform: 'translate(0, 0) scale(.96)', opacity: 1, easing: settle },
        { offset: .4, transform: 'translate(0, 0) scale(1)', opacity: 1 },
        { offset: .58, transform: 'translate(0, 0) scale(1)', opacity: 1, easing: passage },
        { offset: .92, transform: destination(camera, arrival), opacity: 1 },
        { offset: 1, transform: destination(camera, arrival), opacity: 0 },
      ],
    },
    ...letters.map((element, index) => {
      const from = .24 + index * .026;
      return {
        element,
        frames: [
          { offset: 0, opacity: 0, transform: 'translateY(9px)', filter: 'blur(5px)' },
          { offset: from, opacity: 0, transform: 'translateY(9px)', filter: 'blur(5px)', easing: settle },
          { offset: from + .13, opacity: 1, transform: 'none', filter: 'blur(0px)' },
          { offset: .57 + index * .006, opacity: 1, transform: 'none', filter: 'blur(0px)', easing: 'ease-in' },
          { offset: .68 + index * .006, opacity: 0, transform: 'translateY(-5px)', filter: 'blur(3px)' },
          { offset: 1, opacity: 0, transform: 'translateY(-5px)', filter: 'blur(3px)' },
        ],
      };
    }),
    {
      element: find('.entrance-rail'),
      frames: [
        { offset: 0, opacity: 0, clipPath: 'inset(-20px 100% -20px 0)' },
        { offset: .22, opacity: 1, clipPath: 'inset(-20px 100% -20px 0)', easing: 'cubic-bezier(.4,0,.3,1)' },
        { offset: .46, opacity: 1, clipPath: 'inset(-20px -20px -20px 0)' },
        { offset: .58, opacity: 1, easing: 'ease-in' },
        { offset: .7, opacity: 0, clipPath: 'inset(-20px -20px -20px 0)' },
        { offset: 1, opacity: 0, clipPath: 'inset(-20px -20px -20px 0)' },
      ],
    },
    {
      element: find('.entrance-spark'),
      frames: [
        { offset: 0, transform: 'translateX(0)' },
        { offset: .22, transform: 'translateX(0)', easing: 'cubic-bezier(.4,0,.3,1)' },
        { offset: .46, transform: 'translateX(100%)' },
        { offset: 1, transform: 'translateX(100%)' },
      ],
    },
    {
      // There is only one star: the toolbar's own appears as the travelling one lands on it.
      element: arrival.querySelector('.room-star .north-star'),
      frames: [{ offset: 0, opacity: 0 }, { offset: .92, opacity: 0 }, { offset: 1, opacity: 1 }],
    },
    ...['.room-title', '.room-prose'].map((field, index) => ({
      element: arrival.querySelector(field),
      frames: [
        { offset: 0, translate: '0 18px' },
        { offset: .64 + index * .03, translate: '0 18px', easing: settle },
        { offset: .95 + index * .03, translate: '0 0' },
        { offset: 1, translate: '0 0' },
      ],
    })),
    {
      element: arrival,
      frames: [
        { offset: 0, opacity: 0, '--arrival': '0px' },
        { offset: .6, opacity: 0, '--arrival': '0px', easing: 'ease-out' },
        { offset: .64, opacity: 1, '--arrival': '40px', easing: 'cubic-bezier(.45,.05,.35,1)' },
        { offset: 1, opacity: 1, '--arrival': `${reach}px` },
      ],
    },
  ];

  const startTime = document.timeline.currentTime;
  return tracks.flatMap(({ element, frames }) => {
    if (!element) return [];
    const animation = element.animate(frames, { duration, fill: 'both' });
    if (startTime !== null) animation.startTime = startTime;
    return [animation];
  });
}
