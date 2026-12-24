# SecondBrain — Local-First Personal Productivity Workspace

A lightweight, **100% local-first** personal productivity workspace combining rich-text notes, task management, scheduled reminders, calendar planning, goals, custom learning roadmaps, a Pomodoro focus timer, a private daily journal, a curated resources library, and real-data analytics.

- **No accounts or login** — opens immediately.
- **No external database or API keys** — powered by **IndexedDB (Dexie.js)** + **LocalStorage** preferences.
- **Works completely offline** — installable Progressive Web App (PWA) with Service Worker precaching.
- **Full data ownership** — validated JSON backup/restore (Merge & Replace), `.md`/`.txt` note exports, CSV task export, and periodic backup reminders.

Built with **React 19**, **TypeScript**, **Vite**, **Tailwind CSS v4**, **TipTap**, **Dexie.js**, **Recharts**, and **vite-plugin-pwa**.

---

## Features

- **Home Dashboard**: Dynamic greeting (`Asia/Kolkata` default), quick-capture bar, customizable widgets, real-data KPIs, today's tasks, upcoming reminders & events, recent notes, active goals, and weekly summary.
- **Universal Inbox**: Capture ideas, tasks, links, or reminders and convert them in one click.
- **Rich-Text Notes**: TipTap editor with Markdown shortcuts, headings, lists, checklists, tables, syntax-highlighted code blocks (`lowlight`), offline KaTeX math blocks, hyperlinks, folders, tags, pin/favorite/archive, duplicate, trash/recovery, merged autosave, word count, distraction-free mode, entity linking, and `.md`/`.txt` export.
- **Tasks**: Today/Upcoming/Overdue/Completed/All views, List & Kanban views, drag-and-drop reordering (`@dnd-kit`), subtasks, priorities, categories/tags, custom recurring rules, and goal linking.
- **Reminders & Local Notifications**: One-time & recurring reminders stored in IndexedDB, missed-reminder detection on reopen, snooze (`+15m`, `+1h`, `+1d`), completed/history tabs, in-app Notification Centre, and browser `Notification` API support while the app is open. Clearly documents that background alerts when the app is closed require server-side infrastructure.
- **Calendar**: Day, Week, and Month views with recurring events, all-day events, category colors, and task/reminder overlays.
- **Goals**: Daily, weekly, monthly, and yearly goals with custom milestones and auto-derived progress percentages.
- **Learning Tracker**: Custom learning roadmaps with topics, exercises, projects, milestones, study session logging, and linked notes.
- **Focus Timer**: Pomodoro & custom duration countdown with accurate timestamp-based delta across tab switches, task linking, optional Web Audio completion chime, session history, and distraction-free view.
- **Private Journal**: Calendar-based daily entries with structured prompts (*What I learned today*, *Tomorrow's priorities*, *Daily reflection*), rich-text editor, tags, search, and merged autosave.
- **Resources Library**: Organize websites, articles, YouTube videos, courses, docs, GitHub repos, PDFs, and bookmarks with folders, tags, favorites, and reading status.
- **Command Palette (`Ctrl/Cmd + K`)**: Universal search across all entities, quick creation, navigation, theme toggle, and `G + key` keyboard shortcuts.
- **Real-Data Analytics**: Recharts visualizations for daily task completions, focus/study minutes, 30-day trend, 12-week activity heatmap, consecutive streak, and learning progress.
- **Backup & Restore**: Full JSON export, validated JSON import with record-count preview, atomic **Merge** vs **Replace** strategies, confirmation before destructive wipes, and configurable periodic backup reminder banner.

---

## Quick Start

```bash
npm install
npm run dev
```

No `.env` file, API keys, or cloud setup required.

---

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start local Vite development server |
| `npm run build` | Type-check (`tsc -b`) and create production + PWA bundle |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run `oxlint` static checks |
| `npx vitest run` | Run unit and integration tests |

---

## Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md) — Local-first design, Dexie.js + LocalStorage split, offline PWA, and reminders
- [DATABASE.md](./DATABASE.md) — IndexedDB (Dexie.js) schema, indexes, and non-destructive migrations
- [DEVELOPMENT.md](./DEVELOPMENT.md) — Local setup, testing, backup testing, and Vercel deployment
- [SECURITY.md](./SECURITY.md) — Privacy model, backup validation, XSS/URL safety, and headers
- [CHANGELOG.md](./CHANGELOG.md) — Release history
