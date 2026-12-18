import { useSyncExternalStore } from 'react';

export const timings = [
  { id: 'swift', name: 'Swift', duration: 1500 },
  { id: 'balanced', name: 'Balanced', duration: 2000 },
  { id: 'contemplative', name: 'Contemplative', duration: 2500 },
] as const;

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

function appear(from: number, until: number): Keyframe[] {
  return [
    { offset: 0, opacity: 0 },
    { offset: from, opacity: 0, easing: settle },
    { offset: until, opacity: 1 },
    { offset: 1, opacity: 1 },
  ];
}

const layers = [
  { id: 'primary-star', from: 0, until: .175 },
  { id: 'secondary-rays', from: .045, until: .25 },
  { id: 'engraving-details', from: .065, until: .31 },
  { id: 'celestial-rings', from: .075, until: .29 },
  { id: 'decorative-marks', from: .105, until: .32 },
] as const;

export function animateEntrance(overlay: HTMLElement, arrival: HTMLElement, duration: number): Animation[] {
  const camera = overlay.querySelector('.engraving-camera');
  const wordmark = overlay.querySelector('.entrance-title');
  const engravingLayers = layers.map((layer) => ({
    ...layer,
    element: overlay.querySelector(`#${layer.id}`),
  }));

  if (!camera || !wordmark || engravingLayers.some((layer) => !layer.element)) {
    return [];
  }

  const tracks = [
    ...engravingLayers.map(({ element, from, until }) => ({
      element,
      frames: appear(from, until),
    })),
    {
      element: camera,
      frames: [
        { offset: 0, transform: 'scale(.985)', opacity: 1, easing: settle },
        { offset: .19, transform: 'scale(1)', opacity: 1 },
        { offset: .475, transform: 'scale(1)', opacity: 1, easing: passage },
        { offset: .75, transform: 'scale(2.9)', opacity: .75, easing: settle },
        { offset: .945, transform: 'scale(3.7)', opacity: 0 },
        { offset: 1, transform: 'scale(3.7)', opacity: 0 },
      ],
    },
    {
      element: wordmark,
      frames: [
        { offset: 0, transform: 'translateY(5px)', opacity: 0 },
        { offset: .175, transform: 'translateY(5px)', opacity: 0, easing: settle },
        { offset: .36, transform: 'translateY(0)', opacity: 1 },
        { offset: .475, transform: 'translateY(0)', opacity: 1, easing: settle },
        { offset: .665, transform: 'translateY(-3px)', opacity: 0 },
        { offset: 1, transform: 'translateY(-3px)', opacity: 0 },
      ],
    },
    {
      element: arrival,
      frames: [
        { offset: 0, transform: 'translateY(7px)', opacity: 0 },
        { offset: .75, transform: 'translateY(7px)', opacity: 0, easing: settle },
        { offset: 1, transform: 'translateY(0)', opacity: 1 },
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
