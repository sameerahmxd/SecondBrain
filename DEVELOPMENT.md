# Development Guide

## Prerequisites

- **Node.js 20+** (verified on Node 22)
- **npm 10+**

## Local Setup

```bash
npm install
npm run dev
```

No environment variables, backend services, or API keys are required.

## Testing

```bash
npx vitest run      # Unit & integration tests (Dexie migrations, backup validation, recurrence, Markdown)
npm run lint        # oxlint static checks
npm run build       # Type-check + production bundle + Service Worker precache manifest
```

### What Tests Cover
- `src/test/db.test.ts`: Dexie CRUD, **non-destructive v1 → v2 schema migration**, LocalStorage preference defaults (`Asia/Kolkata`), recurring task spawning, and missed-reminder detection with deduplication.
- `src/test/backup.test.ts`: Invalid JSON rejection, wrong signature rejection, missing `id` rejection, atomic **Merge** (preserves newer local edits) vs **Replace** restores, legacy flat v1 backup migration, and periodic backup reminder checks.
- `src/test/recurrence.test.ts`: Recurrence rule formatting, date advancement, `endDate` bounds, and calendar expansion.
- `src/test/markdown.test.ts`: TipTap JSON → Markdown export, URL sanitization, word counts, and CSV escaping.

## Source Control Hygiene

`.gitignore` explicitly excludes:
- `*backup*.json`, `*export*.json`, `secondbrain-*.json`, `secondbrain-*.csv`
- `*.journal.md`, `personal-notes/`, `backups/`
- `.env` and `.env.*`

Never commit personal notes, journals, or exported backups to GitHub.

## Production Deployment (Vercel)

1. Connect the GitHub repository to Vercel using the **Vite** framework preset.
2. Build command: `npm run build` | Output directory: `dist`.
3. Zero environment variables are needed.
4. `vercel.json` configures SPA routing, security headers, and `Cache-Control: no-cache` on `/sw.js` so PWA updates propagate cleanly without clearing IndexedDB.
5. Before introducing any IndexedDB schema changes in a future deploy, add a new `this.version(N + 1)` block in `src/db/index.ts` and add a migration test in `src/test/db.test.ts`.
