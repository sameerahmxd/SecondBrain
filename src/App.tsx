import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { useWorkspaceStore } from './store/useWorkspaceStore';

const HomePage = lazy(() => import('./pages/HomePage'));
const InboxPage = lazy(() => import('./pages/InboxPage'));
const NotesPage = lazy(() => import('./pages/NotesPage'));
const TasksPage = lazy(() => import('./pages/TasksPage'));
const RemindersPage = lazy(() => import('./pages/RemindersPage'));
const CalendarPage = lazy(() => import('./pages/CalendarPage'));
const GoalsPage = lazy(() => import('./pages/GoalsPage'));
const LearningPage = lazy(() => import('./pages/LearningPage'));
const FocusPage = lazy(() => import('./pages/FocusPage'));
const JournalPage = lazy(() => import('./pages/JournalPage'));
const ResourcesPage = lazy(() => import('./pages/ResourcesPage'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));

function PageLoader() {
  return (
    <div className="flex h-48 items-center justify-center text-xs text-[var(--text-muted)]">
      Loading…
    </div>
  );
}

export default function App() {
  const { initialized, initialize, setOnline, checkDueRemindersInApp } = useWorkspaceStore();

  useEffect(() => {
    void initialize();
  }, [initialize]);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    // Check due reminders cleanly on foreground focus / visibility changes
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkDueRemindersInApp();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkDueRemindersInApp();
      }
    }, 60_000);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(interval);
    };
  }, [setOnline, checkDueRemindersInApp]);

  if (!initialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-[13px] text-[var(--text-muted)]">
        Opening SecondBrain workspace…
      </div>
    );
  }

  return (
    <BrowserRouter>
      <AppShell>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/inbox" element={<InboxPage />} />
            <Route path="/notes" element={<NotesPage />} />
            <Route path="/tasks" element={<TasksPage />} />
            <Route path="/reminders" element={<RemindersPage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/goals" element={<GoalsPage />} />
            <Route path="/learning" element={<LearningPage />} />
            <Route path="/focus" element={<FocusPage />} />
            <Route path="/journal" element={<JournalPage />} />
            <Route path="/resources" element={<ResourcesPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AppShell>
    </BrowserRouter>
  );
}
