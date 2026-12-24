import { Node, mergeAttributes } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from '@tiptap/react';
import katex from 'katex';
import { useMemo, useState } from 'react';

function MathBlockView({ node, updateAttributes }: ReactNodeViewProps) {
  const latex = String(node.attrs.latex || '');
  const [editing, setEditing] = useState(!latex);

  const rendered = useMemo(() => {
    try {
      return katex.renderToString(latex || '\\text{Click to edit equation}', {
        displayMode: true,
        throwOnError: false,
      });
    } catch {
      return latex;
    }
  }, [latex]);

  if (editing) {
    return (
      <NodeViewWrapper className="sb-math-block my-3 text-left">
        <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
          LaTeX Math Expression (blur or press Ctrl+Enter to render)
        </label>
        <textarea
          autoFocus
          value={latex}
          onChange={(e) => updateAttributes({ latex: e.target.value })}
          onBlur={() => setEditing(false)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              setEditing(false);
            }
          }}
          rows={2}
          placeholder="E = mc^2"
          className="w-full rounded border border-[var(--border)] bg-[var(--surface)] p-2 font-mono text-xs text-[var(--text)] focus:outline-none"
        />
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper
      className="sb-math-block my-3 cursor-pointer transition-colors hover:border-[var(--border-strong)]"
      onClick={() => setEditing(true)}
      title="Click to edit LaTeX equation"
    >
      <div dangerouslySetInnerHTML={{ __html: rendered }} />
    </NodeViewWrapper>
  );
}

export const MathBlockExtension = Node.create({
  name: 'mathBlock',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      latex: {
        default: '',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="math-block"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'math-block' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MathBlockView);
  },
});
