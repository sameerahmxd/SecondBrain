// Convert TipTap JSON document into clean portable Markdown for export
interface TipTapNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
  content?: TipTapNode[];
}

function renderMarks(text: string, marks?: TipTapNode['marks']): string {
  if (!marks || marks.length === 0) return text;
  return marks.reduce((acc, mark) => {
    if (mark.type === 'bold') return `**${acc}**`;
    if (mark.type === 'italic') return `*${acc}*`;
    if (mark.type === 'strike') return `~~${acc}~~`;
    if (mark.type === 'code') return `\`${acc}\``;
    if (mark.type === 'link') return `[${acc}](${String(mark.attrs?.href || '')})`;
    return acc;
  }, text);
}

function renderInline(nodes?: TipTapNode[]): string {
  if (!nodes) return '';
  return nodes
    .map((node) => {
      if (node.type === 'text') return renderMarks(node.text || '', node.marks);
      if (node.type === 'hardBreak') return '\n';
      return '';
    })
    .join('');
}

export function tiptapJsonToMarkdown(doc: Record<string, unknown> | null, fallbackText = ''): string {
  if (!doc || !Array.isArray(doc.content)) return fallbackText;
  const blocks = doc.content as TipTapNode[];

  const renderBlock = (node: TipTapNode, indent = ''): string => {
    switch (node.type) {
      case 'heading': {
        const level = Number(node.attrs?.level || 1);
        return `${'#'.repeat(Math.min(6, Math.max(1, level)))} ${renderInline(node.content)}`;
      }
      case 'paragraph':
        return `${indent}${renderInline(node.content)}`;
      case 'blockquote':
        return (node.content || []).map((child) => `> ${renderBlock(child)}`).join('\n');
      case 'codeBlock': {
        const lang = String(node.attrs?.language || '');
        const code = (node.content || []).map((c) => c.text || '').join('');
        return `\`\`\`${lang}\n${code}\n\`\`\``;
      }
      case 'mathBlock':
        return `$$\n${String(node.attrs?.latex || '')}\n$$`;
      case 'horizontalRule':
        return '---';
      case 'bulletList':
        return (node.content || [])
          .map((item) => {
            const inner = (item.content || []).map((c) => renderBlock(c)).join('\n  ');
            return `${indent}- ${inner}`;
          })
          .join('\n');
      case 'orderedList':
        return (node.content || [])
          .map((item, idx) => {
            const inner = (item.content || []).map((c) => renderBlock(c)).join('\n   ');
            return `${indent}${idx + 1}. ${inner}`;
          })
          .join('\n');
      case 'taskList':
        return (node.content || [])
          .map((item) => {
            const checked = item.attrs?.checked ? 'x' : ' ';
            const inner = (item.content || []).map((c) => renderBlock(c)).join(' ');
            return `${indent}- [${checked}] ${inner}`;
          })
          .join('\n');
      case 'table': {
        const rows = node.content || [];
        return rows
          .map((row, rowIdx) => {
            const cells = (row.content || []).map((cell) =>
              (cell.content || []).map((c) => renderBlock(c)).join(' ').replace(/\|/g, '\\|')
            );
            const line = `| ${cells.join(' | ')} |`;
            if (rowIdx === 0) {
              const sep = `| ${cells.map(() => '---').join(' | ')} |`;
              return `${line}\n${sep}`;
            }
            return line;
          })
          .join('\n');
      }
      default:
        return renderInline(node.content);
    }
  };

  return blocks.map((b) => renderBlock(b)).join('\n\n').trim();
}
