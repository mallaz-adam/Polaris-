/** Finds a quoted passage in a page. Spaces and line breaks do not count, since a page and an article break lines differently. */
export function findWords(text: HTMLElement, quote: string) {
  const places: { node: Text; offset: number }[] = [];
  let letters = '';
  const walker = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    for (let offset = 0; offset < node.data.length; offset++) {
      if (/\s/.test(node.data[offset]!)) continue;
      letters += node.data[offset];
      places.push({ node, offset });
    }
  }
  const sought = quote.replace(/\s+/g, '');
  const start = sought ? letters.indexOf(sought) : -1;
  if (start < 0) return null;
  const first = places[start]!;
  const last = places[start + sought.length - 1]!;
  const range = document.createRange();
  range.setStart(first.node, first.offset);
  range.setEnd(last.node, last.offset + 1);
  return range;
}
