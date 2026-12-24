import React, { useEffect, useMemo, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckSquare,
  Download,
  FileText,
  HardDrive,
  Home,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Sun,
  WifiOff,
  X,
} from 'lucide-react';
import { ALL_NAV_ITEMS, NAV_GROUPS } from './navigation';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import { cn, downloadFile, nowIso } from '../../lib/utils';
import { Button, Kbd } from '../ui/primitives';
import { CommandPalette } from '../command/CommandPalette';
import { formatTimePref } from '../../lib/dates';
import { buildFullBackupJson, isBackupOverdue } from '../../lib/backup';

export function AppShell({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    preferences,
    updatePreferences,
    isOnline,
    setCommandOpen,
    notifications,
    upsertRecord,
    inbox_items,
    tasks,
    reminders,
    notes,
    journal_entries,
    goals,
    events,
    learning_paths,
    resources,
    focus_sessions,
    missedRemindersOnReopen,
    clearMissedReopenBanner,
  } = useWorkspaceStore();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  // Two-key Vim-style navigation shortcuts (G then H/N/T/...)
  useEffect(() => {
    let awaitingTarget = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;
      if (inInput || e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (awaitingTarget) {
        awaitingTarget = false;
        if (timer) clearTimeout(timer);
        const routes: Record<string, string> = {
          h: '/',
          i: '/inbox',
          n: '/notes',
          t: '/tasks',
          r: '/reminders',
          c: '/calendar',
          g: '/goals',
          l: '/learning',
          f: '/focus',
          j: '/journal',
          a: '/analytics',
          s: '/settings',
        };
        if (routes[key]) {
          e.preventDefault();
          navigate(routes[key]);
        }
        return;
      }
      if (key === 'g') {
        awaitingTarget = true;
        timer = setTimeout(() => {
          awaitingTarget = false;
        }, 900);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (timer) clearTimeout(timer);
    };
  }, [navigate]);

  const currentNav = ALL_NAV_ITEMS.find((item) =>
    item.path === '/' ? location.pathname === '/' : location.pathname.startsWith(item.path)
  );

  const unreadNotifications = notifications.filter((n) => !n.deleted_at && n.status === 'unread');
  const recentNotifications = notifications.filter((n) => !n.deleted_at).slice(0, 12);
  const inboxCount = inbox_items.filter((i) => !i.deleted_at && !i.processed_at).length;
  const openTasksCount = tasks.filter((t) => !t.deleted_at && t.status !== 'done').length;
  const pendingRemindersCount = reminders.filter(
    (r) => !r.deleted_at && (r.status === 'pending' || r.status === 'snoozed')
  ).length;

  const totalUserRecords = useMemo(
    () =>
      [
        ...notes,
        ...tasks,
        ...reminders,
        ...events,
        ...goals,
        ...learning_paths,
        ...journal_entries,
        ...resources,
        ...focus_sessions,
        ...inbox_items,
      ].filter((r) => !r.deleted_at).length,
    [notes, tasks, reminders, events, goals, learning_paths, journal_entries, resources, focus_sessions, inbox_items]
  );

  const backupStatus = useMemo(
    () => isBackupOverdue(preferences, totalUserRecords),
    [preferences, totalUserRecords]
  );

  const isDark =
    preferences.theme === 'dark' ||
    (preferences.theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const toggleTheme = () => {
    updatePreferences({ theme: isDark ? 'light' : 'dark' });
  };

  const markAllRead = async () => {
    for (const n of unreadNotifications) {
      await upsertRecord('notifications', { ...n, status: 'read' });
    }
  };

  const handleQuickBackupExport = async () => {
    const json = await buildFullBackupJson();
    downloadFile(
      `secondbrain-backup-${new Date().toISOString().slice(0, 10)}.json`,
      json,
      'application/json'
    );
    updatePreferences({ last_backup_at: nowIso(), backup_banner_dismissed_at: null });
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--bg)] text-[var(--text)]">
      {/* Desktop collapsible sidebar */}
      <aside
        className={cn(
          'hidden md:flex md:flex-col md:h-screen shrink-0 border-r border-[var(--border)] bg-[var(--surface)] transition-[width] duration-150',
          collapsed ? 'md:w-[60px]' : 'md:w-[232px]'
        )}
      >
        <div className="flex h-12 items-center justify-between border-b border-[var(--border)] px-3">
          {!collapsed && (
            <button
              type="button"
              onClick={() => navigate('/')}
              className="flex items-center gap-2 text-left"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded bg-[var(--primary)] text-[11px] font-semibold text-[var(--primary-fg)]">
                S
              </span>
              <span className="font-[var(--font-display)] text-[14px] font-semibold tracking-tight">
                SecondBrain
              </span>
            </button>
          )}
          <Button
            variant="ghost"
            size="iconSm"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={collapsed ? 'mx-auto' : ''}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </Button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 py-2.5" aria-label="Primary navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="mb-3.5 last:mb-0">
              {!collapsed && (
                <div className="mb-1 px-2 text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const count =
                    item.path === '/inbox'
                      ? inboxCount
                      : item.path === '/tasks'
                        ? openTasksCount
                        : item.path === '/reminders'
                          ? pendingRemindersCount
                          : 0;
                  return (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      end={item.path === '/'}
                      title={collapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] font-medium transition-colors',
                          collapsed && 'justify-center px-0',
                          isActive
                            ? 'bg-[var(--surface-subtle)] text-[var(--text)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]'
                        )
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                      {!collapsed && count > 0 && (
                        <span className="rounded px-1.5 text-[11px] font-normal text-[var(--text-muted)]">
                          {count}
                        </span>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-[var(--border)] p-2.5">
          {!collapsed ? (
            <div className="flex items-center justify-between gap-2 rounded-md px-1.5 py-1 text-[11.5px] text-[var(--text-muted)]">
              <span className="truncate flex items-center gap-1.5">
                <HardDrive className="h-3 w-3 shrink-0" />
                On-Device · Local
              </span>
              <span
                className={cn(
                  'h-1.5 w-1.5 shrink-0 rounded-full',
                  isOnline ? 'bg-[var(--success)]' : 'bg-[var(--warning)]'
                )}
                title={isOnline ? 'Online (data stays local)' : 'Offline (all features work)'}
              />
            </div>
          ) : (
            <div className="flex justify-center py-1">
              <HardDrive
                className="h-3.5 w-3.5 text-[var(--text-muted)]"
                aria-label="Stored locally on this device"
              />
            </div>
          )}
        </div>
      </aside>

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top bar */}
        <header className="z-30 flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg)]/95 px-3 backdrop-blur-sm md:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              variant="ghost"
              size="iconSm"
              className="md:hidden"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </Button>
            <span className="truncate text-[13.5px] font-medium text-[var(--text)]">
              {currentNav?.label || 'SecondBrain'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Search / Command palette trigger */}
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="flex h-7 items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 text-xs text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] sm:w-48"
              aria-label="Open command palette"
            >
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden flex-1 text-left sm:inline">Search...</span>
              <Kbd className="hidden sm:inline-flex">⌘K</Kbd>
            </button>

            {/* Offline / Local status pill */}
            <button
              type="button"
              onClick={() => navigate('/settings')}
              className={cn(
                'hidden h-7 items-center gap-1.5 rounded-md border border-[var(--border)] px-2 text-[11.5px] sm:inline-flex hover:bg-[var(--surface-subtle)]',
                isOnline ? 'text-[var(--text-muted)]' : 'text-[var(--warning)]'
              )}
              title="All data is saved locally in IndexedDB. Click to manage backups."
            >
              {isOnline ? <HardDrive className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              <span>{isOnline ? 'Local' : 'Offline'}</span>
            </button>

            {/* Notification centre */}
            <div className="relative">
              <Button
                variant="ghost"
                size="iconSm"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notification centre"
                className="relative"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifications.length > 0 && (
                  <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[var(--danger)]" />
                )}
              </Button>

              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setNotifOpen(false)} />
                  <div className="sb-fade-in absolute right-0 top-9 z-40 w-80 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-lg">
                    <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-2">
                      <span className="text-xs font-semibold text-[var(--text)]">Notifications</span>
                      {unreadNotifications.length > 0 && (
                        <button
                          type="button"
                          onClick={markAllRead}
                          className="flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text)]"
                        >
                          <Check className="h-3 w-3" /> Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-72 overflow-y-auto">
                      {recentNotifications.length === 0 ? (
                        <p className="px-4 py-8 text-center text-xs text-[var(--text-muted)]">
                          You're all caught up. Due and missed reminders appear here.
                        </p>
                      ) : (
                        recentNotifications.map((n) => (
                          <div
                            key={n.id}
                            className={cn(
                              'border-b border-[var(--border)] px-3 py-2.5 text-left last:border-b-0',
                              n.status === 'unread' && 'bg-[var(--surface-subtle)]/70'
                            )}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-[12.5px] font-medium text-[var(--text)]">{n.title}</p>
                              <span className="shrink-0 text-[10.5px] text-[var(--text-muted)]">
                                {formatTimePref(n.created_at, preferences.time_format, preferences.timezone)}
                              </span>
                            </div>
                            {n.body && <p className="mt-0.5 text-[11.5px] text-[var(--text-secondary)]">{n.body}</p>}
                          </div>
                        ))
                      )}
                    </div>
                    <div className="border-t border-[var(--border)] px-3 py-1.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          navigate('/reminders');
                        }}
                        className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text)]"
                      >
                        Manage reminders →
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Theme toggle */}
            <Button
              variant="ghost"
              size="iconSm"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </div>
        </header>

        {/* Main page content */}
        <main className="flex-1 overflow-y-auto px-4 py-5 pb-24 md:px-7 md:py-6 md:pb-8">
          <div className="mx-auto w-full max-w-[1220px]">
            {/* Missed Reminders Reopen Notice */}
            {missedRemindersOnReopen > 0 && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--warning)]/40 bg-[var(--warning-bg)] px-3.5 py-2.5 text-[12.5px] text-[var(--warning)]">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    {missedRemindersOnReopen} reminder{missedRemindersOnReopen === 1 ? ' was' : 's were'} missed
                    while the app was closed.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      clearMissedReopenBanner();
                      navigate('/reminders');
                    }}
                  >
                    Review
                  </Button>
                  <button
                    type="button"
                    onClick={clearMissedReopenBanner}
                    aria-label="Dismiss missed reminders notice"
                    className="p-0.5 hover:opacity-80"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Periodic In-App Backup Reminder */}
            {backupStatus.overdue && location.pathname !== '/settings' && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[12.5px]">
                <span className="text-[var(--text-secondary)]">
                  {backupStatus.daysSinceLastBackup === null
                    ? 'Your data is stored only on this device. Export a JSON backup to stay safe.'
                    : `It has been ${backupStatus.daysSinceLastBackup} days since your last backup.`}
                </span>
                <div className="flex items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={() => void handleQuickBackupExport()}>
                    <Download className="h-3.5 w-3.5" /> Back up now
                  </Button>
                  <button
                    type="button"
                    onClick={() => updatePreferences({ backup_banner_dismissed_at: nowIso() })}
                    aria-label="Remind me tomorrow"
                    title="Dismiss for 24 hours"
                    className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {children}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="pb-safe fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-[var(--border)] bg-[var(--surface)]/95 px-2 pt-1.5 backdrop-blur-sm md:hidden"
      >
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            cn(
              'flex flex-col items-center gap-0.5 rounded-md px-3 py-1 text-[10.5px]',
              isActive ? 'font-medium text-[var(--text)]' : 'text-[var(--text-muted)]'
            )
          }
        >
          <Home className="h-4 w-4" />
          Home
        </NavLink>
        <NavLink
          to="/tasks"
          className={({ isActive }) =>
            cn(
              'flex flex-col items-center gap-0.5 rounded-md px-3 py-1 text-[10.5px]',
              isActive ? 'font-medium text-[var(--text)]' : 'text-[var(--text-muted)]'
            )
          }
        >
          <CheckSquare className="h-4 w-4" />
          Tasks
        </NavLink>
        <button
          type="button"
          onClick={() => navigate('/inbox')}
          aria-label="Quick capture inbox"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--primary)] text-[var(--primary-fg)]"
        >
          <Plus className="h-4 w-4" />
        </button>
        <NavLink
          to="/notes"
          className={({ isActive }) =>
            cn(
              'flex flex-col items-center gap-0.5 rounded-md px-3 py-1 text-[10.5px]',
              isActive ? 'font-medium text-[var(--text)]' : 'text-[var(--text-muted)]'
            )
          }
        >
          <FileText className="h-4 w-4" />
          Notes
        </NavLink>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center gap-0.5 rounded-md px-3 py-1 text-[10.5px] text-[var(--text-muted)]"
        >
          <Menu className="h-4 w-4" />
          More
        </button>
      </nav>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-black/45" onClick={() => setMobileMenuOpen(false)} />
          <div className="sb-fade-in relative z-10 flex w-72 max-w-[82vw] flex-col border-r border-[var(--border)] bg-[var(--surface)]">
            <div className="flex h-12 items-center justify-between border-b border-[var(--border)] px-4">
              <span className="font-[var(--font-display)] text-sm font-semibold">SecondBrain</span>
              <Button variant="ghost" size="iconSm" onClick={() => setMobileMenuOpen(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-3">
              {NAV_GROUPS.map((group) => (
                <div key={group.label} className="mb-4">
                  <div className="mb-1 px-2 text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    {group.label}
                  </div>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.path}
                        to={item.path}
                        end={item.path === '/'}
                        onClick={() => setMobileMenuOpen(false)}
                        className={({ isActive }) =>
                          cn(
                            'flex items-center gap-2.5 rounded-md px-2 py-2 text-[13.5px]',
                            isActive
                              ? 'bg-[var(--surface-subtle)] font-medium text-[var(--text)]'
                              : 'text-[var(--text-secondary)]'
                          )
                        }
                      >
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </NavLink>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <CommandPalette />
    </div>
  );
}
