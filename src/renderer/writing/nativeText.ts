import type { TextSelection } from './draft';

type Place = { node: Node; start: number; length: number };
type Boundary = { start: number; length: number; childOffsets?: number[] };

// Blink uses both literal LF text nodes and division/BR line boxes for plain input.
function indexNativeText(editor: HTMLElement) {
  let length = 0;
  let lineStart = true;
  const parts: string[] = [];
  const places: Place[] = [];
  const boundaries = new Map<Node, Boundary>();

  function append(text: string) {
    if (!text) return;
    parts.push(text);
    length += text.length;
    lineStart = text.endsWith('\n');
  }

  function visit(container: Node) {
    const start = length;
    const childOffsets: number[] = [];
    let previousBlock = false;
    for (const child of container.childNodes) {
      const block = child instanceof HTMLDivElement || child instanceof HTMLParagraphElement;
      if (child.previousSibling && (previousBlock || block && !lineStart)) append('\n');
      childOffsets.push(length);

      if (child instanceof Text) {
        // A separate final LF following a real LF paints the empty last line.
        const placeholder = child === container.lastChild && child.data === '\n' &&
          child.previousSibling instanceof Text && child.previousSibling.data.endsWith('\n');
        const value = placeholder ? '' : child.data;
        const place = { node: child, start: length, length: value.length };
        places.push(place);
        boundaries.set(child, place);
        append(value);
      } else if (child instanceof HTMLBRElement) {
        const start = length;
        const placeholder = child === container.lastChild &&
          (!child.previousSibling || child.previousSibling instanceof HTMLBRElement ||
            child.previousSibling instanceof Text && child.previousSibling.data.endsWith('\n'));
        if (placeholder) places.push({ node: container, start, length: 0 });
        else append('\n');
        boundaries.set(child, { start, length: length - start });
      } else {
        visit(child);
      }

      previousBlock = block;
    }
    childOffsets.push(length);
    boundaries.set(container, { start, length: length - start, childOffsets });
  }

  visit(editor);
  return { parts, places, boundaries, length };
}

export function readNativeText(editor: HTMLElement): string {
  return indexNativeText(editor).parts.join('');
}

export function seedNativeText(editor: HTMLElement, text: string) {
  editor.textContent = text;
  if (text.endsWith('\n')) editor.append(document.createTextNode('\n'));
}

export type NativeSelectionBoundary = Pick<Selection, 'anchorNode' | 'anchorOffset' | 'focusNode' | 'focusOffset'>;

export function readNativeSelection(
  editor: HTMLElement,
  selection: NativeSelectionBoundary | null = document.getSelection(),
): TextSelection | null {
  if (!selection?.anchorNode || !selection.focusNode ||
      !editor.contains(selection.anchorNode) || !editor.contains(selection.focusNode)) {
    return null;
  }

  const { boundaries, length } = indexNativeText(editor);
  function offsetAt(node: Node, offset: number) {
    const boundary = boundaries.get(node);
    if (!boundary) return length;
    return boundary.childOffsets
      ? boundary.childOffsets[Math.min(offset, boundary.childOffsets.length - 1)] ?? length
      : boundary.start + Math.min(offset, boundary.length);
  }

  return {
    anchor: offsetAt(selection.anchorNode, selection.anchorOffset),
    focus: offsetAt(selection.focusNode, selection.focusOffset),
  };
}

export function nativeSelectionPoints(editor: HTMLElement, saved: TextSelection) {
  const { places, length } = indexNativeText(editor);
  function positionAt(offset: number): [Node, number] {
    const target = Math.max(0, Math.min(offset, length));
    const exact = places.find((place) => target === place.start || target < place.start + place.length && target > place.start);
    if (exact) return [exact.node, target - exact.start];
    for (let i = places.length - 1; i >= 0; i--) {
      const place = places[i];
      if (place && place.start + place.length <= target) return [place.node, place.length];
    }
    return [editor, 0];
  }

  return { anchor: positionAt(saved.anchor), focus: positionAt(saved.focus) };
}

export function restoreNativeSelection(editor: HTMLElement, saved: TextSelection) {
  const { anchor, focus } = nativeSelectionPoints(editor, saved);
  document.getSelection()?.setBaseAndExtent(...anchor, ...focus);
}
