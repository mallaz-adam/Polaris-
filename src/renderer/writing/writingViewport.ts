export function findWritingScrollport(field: HTMLElement): HTMLElement | null {
  return field.closest<HTMLElement>('[data-writing-scrollport]');
}

export function readWritingViewport(scrollport: HTMLElement) {
  const rect = scrollport.getBoundingClientRect();
  const left = rect.left + scrollport.clientLeft;
  const top = rect.top + scrollport.clientTop;

  return {
    left, top,
    right: left + scrollport.clientWidth,
    bottom: top + scrollport.clientHeight,
    scrollLeft: scrollport.scrollLeft,
    scrollTop: scrollport.scrollTop,
  };
}
