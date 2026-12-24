# Architecture Guide

This document explains how **SecondBrain** works as a **100% local-first** web application.

## 1. High-Level Architecture

SecondBrain has **no backend server, no authentication layer, and no external database**. Everything runs inside the user's browser and works offline after the first load:

- **UI Layer (`src/pages/`, `src/components/`)**: React 19 + TypeScript styled with Tailwind CSS v4 and monochrome CSS tokens (`src/index.css`).
- **State Layer (`src/store/useWorkspaceStore.ts`)**: A Zustand store hydrated once from IndexedDB and LocalStorage, performing optimistic in-memory updates alongside immediate Dexie writes.
- **Primary Database (`src/db/index.ts`)**: **Dexie.js** wrapping IndexedDB (`SecondBrainLocalDB`) for all notes, tasks, reminders, events, goals, learning logs, journals, resources, focus sessions, inbox items, and notifications.
- **Preferences (`src/lib/preferences.ts`)**: **LocalStorage** holds only tiny UI configuration values (theme, accent, display name, timezone `Asia/Kolkata`, date/time formats, focus defaults, dashboard sections, backup cadence, `last_backup_at`).
- **Backup & Restore (`src/lib/backup.ts`)**: Exports a versioned JSON envelope, strictly validates imported files before modifying any data, and performs atomic **Merge** or **Replace** restores inside a single Dexie transaction.
- **Persistent Storage (`src/lib/storage.ts`)**: Calls `navigator.storage.persist()` where supported and reports quota usage inside Settings.
- **Service Worker & PWA (`src/sw.ts`)**: `vite-plugin-pwa` (`injectManifest`) precaches the app shell, JS/CSS chunks, icons, and self-hosted fonts (`Inter Variable`, `Geist Variable`, `KaTeX`) so every core feature works offline.

## 2. Directory Structure

```text
secondbrain/
├── public/                     # Favicon and PWA icons
├── src/
│   ├── components/
│   │   ├── command/            # Ctrl/Cmd + K CommandPalette
│   │   ├── editor/             # TipTap RichTextEditor + KaTeX MathBlock
│   │   ├── layout/             # AppShell (pinned sidebar, topbar, banners, mobile nav)
│   │   └── ui/                 # Reusable monochrome UI primitives
│   ├── db/                     # Dexie.js schema, versioning (v1 -> v2), CRUD helpers
│   ├── lib/                    # backup, preferences, storage, notifications, dates, recurrence, markdown, audio, utils
│   ├── pages/                  # 13 lazy-loaded workspace routes
│   ├── store/                  # Zustand local-first workspace store
│   ├── test/                   # Vitest + fake-indexeddb unit & integration tests
│   ├── types/                  # Shared TypeScript domain models
│   ├── App.tsx                 # Lazy routes & foreground reminder check lifecycle
│   ├── index.css               # Monochrome CSS variables, typography, prose & math styles
│   ├── main.tsx                # App mount & service worker registration
│   └── sw.ts                   # Workbox precaching + local notification click handler
├── vercel.json                 # SPA routing, security headers, SW cache control
└── vite.config.ts              # Tailwind v4, PWA injectManifest, vendor chunk splitting
```

## 3. Data Flow

1. User edits a note, toggles a task, or saves a resource.
2. `useWorkspaceStore` updates Zustand state instantaneously.
3. The mutation persists immediately to **Dexie.js** (`IndexedDB`).
4. On Notes & Journal, rapid edits across title/prompts/editor are merged into a pending patch queue (`400ms` debounce) and flushed cleanly on unmount or view switch so no field overwrites another.
5. Preferences (theme, timezone, backup cadence) write directly to **LocalStorage**.

## 4. Reminders Architecture

Because SecondBrain has no backend push server:
- Reminder schedules persist in IndexedDB (`reminders` table).
- While the app is open, a periodic foreground check (`60s` + `visibilitychange`) evaluates due and snoozed reminders, logs them to the in-app **Notification Centre**, and triggers the browser `Notification` API if permitted.
- On reopening the app, `checkDueRemindersInApp(true)` detects overdue reminders that expired while the app was closed, labels them `missed`, logs an in-app notification without duplicates, and surfaces a reopen banner.
- The UI explicitly informs users that reliable background delivery while the app is closed requires server-side infrastructure.

## 5. Performance Optimization (8 GB RAM & Budget Android)

- Removing external auth/DB SDKs reduced the production bundle by ~218 kB raw (~56 kB gzip).
- Every route is code-split via `React.lazy`.
- Heavy dependencies (`@tiptap`, `recharts`, `katex`, `dexie`) compile into separate cacheable chunks.
- Self-hosted fonts eliminate network stalls and render instantly offline.
- Minimal monochrome borders avoid expensive backdrop-blur stacks and heavy animations.
