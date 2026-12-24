# Changelog

## [2.0.0] — 2026-12-24 (Local-First Architecture)

### Changed
- **Removed** all authentication, login, signup, account management, Supabase dependencies (`@supabase/supabase-js`), `supabase/` SQL migrations & Edge Functions, and `idb`.
- **Migrated** primary persistence to **Dexie.js** (`SecondBrainLocalDB`) with versioned, non-destructive `v1 -> v2` schema migrations and a one-time legacy copy safeguard.
- **Moved** lightweight preferences (theme, accent, display name, timezone `Asia/Kolkata`, formats, focus defaults, backup cadence) to **LocalStorage**.
- **Added** validated **JSON Backup & Restore** (`src/lib/backup.ts`) with record-count preview, atomic **Merge** vs **Replace** strategies, explicit destructive confirmation checkboxes, legacy v1 format compatibility, and periodic in-app backup reminders.
- **Added** Browser Persistent Storage API integration (`navigator.storage.persist()` + quota usage estimate) and PWA `beforeinstallprompt` install button in Settings.
- **Improved** local reminders with missed-reminder detection on reopen, `+15m`/`+1h`/`+1d` snooze, browser `Notification` API support while open, and clear disclaimer that background alerts when closed require server-side infrastructure.
- **Hardened** `.gitignore` to keep personal notes, journals, and backup exports out of GitHub.

## [1.0.0] — 2026-12-24

### Added
- Initial SecondBrain build with all 13 workspace sections, TipTap rich-text editor with KaTeX & lowlight, Tasks with List/Kanban + drag-and-drop, Calendar Day/Week/Month, Goals, Learning Tracker, Focus Timer, Journal, Resources, Command Palette (`Ctrl/Cmd + K`), Recharts Analytics, PWA precaching, and documentation.
