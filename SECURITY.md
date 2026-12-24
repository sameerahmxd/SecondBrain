# Security & Privacy

## 1. Local-Only Privacy Model

SecondBrain stores **all** personal data locally inside your browser's IndexedDB (`SecondBrainLocalDB`) and lightweight UI preferences inside `localStorage`.
- **Zero telemetry, zero analytics tracking, zero third-party cloud databases.**
- **Zero accounts, zero passwords, zero API keys.**
- Your notes, tasks, reminders, and journal entries never leave your device unless **you** explicitly export a backup file.

## 2. Safe Backup Restoration

`validateBackupJson()` in [src/lib/backup.ts](./src/lib/backup.ts) inspects every imported file **before** touching IndexedDB:
- Rejects malformed JSON, wrong `app` signature, non-array tables, and records missing a valid string `id`.
- Strips deprecated cloud fields (`user_id`, `sync_status`) from legacy exports.
- Executes **Merge** and **Replace** operations inside a single atomic Dexie read-write transaction (if anything throws, existing data rolls back untouched).
- Requires an explicit confirmation checkbox before **Replace Everything** or **Clear Local Data** can run.

## 3. Input Validation & XSS Protection

- User-entered URLs in Resources, TipTap links, and Learning topics pass through `safeUrl()`, which rejects non-`http:`/`https:` protocols such as `javascript:`.
- External links open with `rel="noopener noreferrer nofollow"`.
- KaTeX renders math with `throwOnError: false` inside a controlled node view.
- CSV task exports neutralize formula/quote edge cases with `escapeCsv()`.

## 4. Security Headers (`vercel.json`)

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Cache-Control: no-cache, no-store, must-revalidate` on `/sw.js`

## 5. Browser Storage Caveat

Local browser storage can be cleared if a user wipes site data or if an OS reclaims storage under extreme low-disk pressure. SecondBrain requests `navigator.storage.persist()` automatically, displays persistence status in Settings, and shows periodic in-app backup reminders to encourage regular JSON exports.
