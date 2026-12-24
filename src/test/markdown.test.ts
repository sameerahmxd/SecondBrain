import { describe, expect, it } from 'vitest';
import { tiptapJsonToMarkdown } from '../lib/markdown';
import { countWords, escapeCsv, safeUrl } from '../lib/utils';

describe('markdown export and safety helpers', () => {
  it('converts TipTap JSON nodes cleanly to Markdown', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Overview' }] },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Read ', marks: [] },
            { type: 'text', text: 'docs', marks: [{ type: 'link', attrs: { href: 'https://example.com' } }] },
          ],
        },
        {
          type: 'taskList',
          content: [
            {
              type: 'taskItem',
              attrs: { checked: true },
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Write tests' }] }],
            },
          ],
        },
        { type: 'mathBlock', attrs: { latex: 'E = mc^2' } },
      ],
    };

    const md = tiptapJsonToMarkdown(doc);
    expect(md).toContain('## Overview');
    expect(md).toContain('[docs](https://example.com)');
    expect(md).toContain('- [x] Write tests');
    expect(md).toContain('$$\nE = mc^2\n$$');
  });

  it('rejects unsafe javascript: URLs', () => {
    expect(safeUrl('javascript:alert(1)')).toBe('');
    expect(safeUrl('https://github.com/vercel/vite')).toBe('https://github.com/vercel/vite');
    expect(safeUrl('developer.mozilla.org')).toBe('https://developer.mozilla.org/');
  });

  it('counts words and escapes CSV cells properly', () => {
    expect(countWords('   Hello   SecondBrain  world ')).toBe(3);
    expect(countWords('')).toBe(0);
    expect(escapeCsv('hello, "world"')).toBe('"hello, ""world"""');
  });
});
