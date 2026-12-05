import { getSearchQuery } from "@codemirror/search";
import { RangeSetBuilder } from "@codemirror/state";
import { Decoration, type DecorationSet, type EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";

const match = Decoration.mark({ class: "cm-searchMatch" });
const current = Decoration.mark({ class: "cm-searchMatch cm-searchMatch-selected" });

/**
 * Highlights every match of the active search query in the visible part of the document.
 * CodeMirror's own highlighter only runs while its search panel is open; this app uses its own search bar.
 */
export const searchHighlight = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = this.build(view);
    }

    update(u: ViewUpdate) {
      if (u.docChanged || u.viewportChanged || u.selectionSet || getSearchQuery(u.state) !== getSearchQuery(u.startState)) {
        this.decorations = this.build(u.view);
      }
    }

    build(view: EditorView) {
      const query = getSearchQuery(view.state);
      if (!query.valid) return Decoration.none;
      const builder = new RangeSetBuilder<Decoration>();
      const sel = view.state.selection.main;
      let last = -1;
      for (const { from, to } of view.visibleRanges) {
        const cursor = query.getCursor(view.state, from, to);
        for (let r = cursor.next(); !r.done; r = cursor.next()) {
          const { from: a, to: b } = r.value;
          if (a < last) continue;
          builder.add(a, b, a === sel.from && b === sel.to ? current : match);
          last = b;
        }
      }
      return builder.finish();
    }
  },
  { decorations: (v) => v.decorations },
);
