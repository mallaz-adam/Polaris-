import { flushSync } from 'react-dom';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden;
const passage = 'cubic-bezier(.45, .05, .15, 1)';

/** Leaves one place for another: the old one thins away over the new. */
export function turnPage(change: () => void) {
  if (still()) return change();
  const { dataset } = document.documentElement;
  dataset.turn = '';
  const transition = document.startViewTransition(() => flushSync(change));
  for (const step of [transition.ready, transition.finished]) step.catch(() => {});
  void transition.finished.catch(() => {}).then(() => { delete dataset.turn; });
}

let chosen: { box: DOMRect; at: number } | undefined;

/** Remembers which picture was pressed, so the article can grow out of it. */
export function carryCover(card: HTMLElement) {
  const box = card.querySelector('.cover img')?.getBoundingClientRect();
  chosen = box?.width ? { box, at: performance.now() } : undefined;
}

/** The small cover in the Archive becomes the large picture above the article. */
export function arriveFromCover(article: HTMLElement) {
  const from = chosen;
  chosen = undefined;
  const picture = article.querySelector<HTMLImageElement>('.article-art img');
  if (!from || !picture || still() || performance.now() - from.at > 1500) return;
  const to = picture.getBoundingClientRect();
  const travelling = picture.cloneNode() as HTMLImageElement;
  travelling.className = 'travelling-cover';
  travelling.setAttribute('aria-hidden', 'true');
  travelling.style.objectPosition = getComputedStyle(picture).objectPosition;
  article.append(travelling);
  const frame = ({ x, y, width, height }: DOMRect) => ({ left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` });
  const animation = travelling.animate([
    { ...frame(from.box), opacity: 1, easing: passage },
    { ...frame(to), opacity: 1, offset: .74, easing: 'ease-in-out' },
    { ...frame(to), opacity: 0 },
  ], { duration: 820, fill: 'both' });
  void animation.finished.catch(() => {}).then(() => travelling.remove());
  return () => animation.cancel();
}
