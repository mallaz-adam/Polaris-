import type { ManuscriptField } from './draft';
import { readNativeSelection } from './nativeText';
import { readWritingViewport } from './writingViewport';

type Coordinates = {
  caret: { x: number; y: number; height: number };
  line: { left: number; right: number; top: number; bottom: number; height: number };
};

export type CaretGeometry = {
  field: ManuscriptField;
  focused: boolean;
  composing: boolean;
  selection: { anchor: number; focus: number; collapsed: boolean } | null;
  source: 'range' | 'line-feed' | 'empty-field' | null;
  viewport: Coordinates | null;
  scroll: Coordinates | null;
  visible: boolean;
};

function measuredRect(range: Range): DOMRect | null {
  return Array.from(range.getClientRects()).find((rect) => rect.height > 0) ?? null;
}

function lineFeedRect(node: Node, offset: number): DOMRect | null {
  const following = node instanceof Text
    ? offset < node.length ? node : node.nextSibling
    : node.childNodes.item(offset);
  const index = following === node ? offset : 0;
  if (following instanceof Text && following.data[index] === '\n') {
    const range = document.createRange();
    range.setStart(following, index);
    range.setEnd(following, index + 1);
    return measuredRect(range);
  }
  if (following instanceof HTMLBRElement) {
    const rect = following.getBoundingClientRect();
    return rect.height > 0 ? rect : null;
  }
  return null;
}

export function readCaretGeometry(editor: HTMLElement, field: ManuscriptField, scrollport: HTMLElement, composing: boolean, includeOffsets = true): CaretGeometry {
  const focused = document.activeElement === editor;
  const selection = document.getSelection();
  // The live overlay needs only viewport coordinates. Index the draft only for diagnostics.
  const offsets = includeOffsets ? readNativeSelection(editor, selection) : null;
  const state: CaretGeometry = {
    field, focused, composing,
    selection: offsets && selection ? { ...offsets, collapsed: selection.isCollapsed } : null,
    source: null, viewport: null, scroll: null, visible: false,
  };

  if (!focused || !selection?.focusNode || !editor.contains(selection.focusNode) || (includeOffsets && !offsets)) return state;

  const style = getComputedStyle(editor);
  const fieldRect = editor.getBoundingClientRect();
  const lineHeight = Number.parseFloat(style.lineHeight);
  const range = document.createRange();
  range.setStart(selection.focusNode, selection.focusOffset);
  range.collapse(true);

  let rect = measuredRect(range);
  let source: CaretGeometry['source'] = rect ? 'range' : null;
  if (!rect) {
    rect = lineFeedRect(selection.focusNode, selection.focusOffset);
    if (rect) source = 'line-feed';
  }
  if (!rect && !editor.textContent) {
    const x = style.textAlign === 'center'
      ? (fieldRect.left + fieldRect.right) / 2
      : style.direction === 'rtl' ? fieldRect.right : fieldRect.left;
    rect = new DOMRect(x, fieldRect.top, 0, lineHeight);
    source = 'empty-field';
  }
  if (!rect || !Number.isFinite(lineHeight)) return state;

  const top = rect.top + (rect.height - lineHeight) / 2;
  const caret = { x: rect.left, y: rect.top, height: rect.height };
  const line = { left: fieldRect.left, right: fieldRect.right, top, bottom: top + lineHeight, height: lineHeight };
  const bounds = readWritingViewport(scrollport);
  const dx = bounds.scrollLeft - bounds.left;
  const dy = bounds.scrollTop - bounds.top;

  return {
    ...state, source, viewport: { caret, line },
    scroll: {
      caret: { x: caret.x + dx, y: caret.y + dy, height: caret.height },
      line: { left: line.left + dx, right: line.right + dx, top: line.top + dy, bottom: line.bottom + dy, height: line.height },
    },
    visible: caret.x >= bounds.left && caret.x <= bounds.right && line.bottom > bounds.top && line.top < bounds.bottom,
  };
}
