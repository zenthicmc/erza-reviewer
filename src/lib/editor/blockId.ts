// Assigns and preserves a stable `blockId` attribute on top-level block
// nodes (including tables and horizontal rules), rendered as
// `data-block-id` in the DOM. This is what lets the rest of the app (findings,
// AI-likeness evidence, two-way highlight, apply/undo) keep addressing a
// specific piece of the article the same way it did with the old block-array
// editor, while the actual editing surface is now a real Tiptap document.
//
// New nodes (created by pressing Enter, pasting, etc.) start without an id;
// the appendTransaction hook assigns one the moment such a node appears.
// Existing ids are never touched, so identity survives edits to a block's
// own content.
import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { shortId } from "@/lib/text/blocks";

export const BLOCK_ID_ATTR = "blockId";
export const BLOCK_NODE_TYPES = [
  "paragraph",
  "heading",
  "blockquote",
  "bulletList",
  "orderedList",
  "table",
  "horizontalRule",
] as const;

const trackedTypes = new Set<string>(BLOCK_NODE_TYPES);

export const BlockId = Extension.create({
  name: "blockId",

  addGlobalAttributes() {
    return [
      {
        types: [...BLOCK_NODE_TYPES],
        attributes: {
          [BLOCK_ID_ATTR]: {
            default: null,
            parseHTML: (element: HTMLElement) => element.getAttribute("data-block-id"),
            renderHTML: (attributes: Record<string, unknown>) => {
              const id = attributes[BLOCK_ID_ATTR];
              return id ? { "data-block-id": id } : {};
            },
          },
        },
      },
    ];
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("blockId"),
        appendTransaction: (transactions, _oldState, newState) => {
          if (!transactions.some((t) => t.docChanged)) return null;
          let tr = newState.tr;
          let changed = false;
          newState.doc.descendants((node, pos, parent) => {
            if (parent !== newState.doc) return true; // only top-level blocks
            if (!trackedTypes.has(node.type.name)) return true;
            if (!node.attrs[BLOCK_ID_ATTR]) {
              tr = tr.setNodeMarkup(pos, undefined, {
                ...node.attrs,
                [BLOCK_ID_ATTR]: shortId("b"),
              });
              changed = true;
            }
            return false; // don't descend into this node's children
          });
          return changed ? tr : null;
        },
      }),
    ];
  },
});
