import { DEFAULT_TIMEZONE } from './dates';
import type { UserPreferences } from '../types/models';

const STORAGE_KEY = 'secondbrain-preferences-v1';
const THEME_KEY = 'secondbrain-theme';

export const defaultPreferences: UserPreferences = {
  display_name: '',
  theme: 'system',
  accent: 'zinc',
  timezone: DEFAULT_TIMEZONE,
  date_format: 'DD MMM YYYY',
  time_format: '12h',
  first_day_of_week: 1,
  focus_work_min: 25,
  focus_short_break_min: 5,
  focus_long_break_min: 15,
  focus_sessions_before_long: 4,
  sound_enabled: true,
  browser_notifications_enabled: false,
  reminder_lead_minutes: 0,
  backup_reminder_days: 7,
  last_backup_at: null,
  backup_banner_dismissed_at: null,
  dashboard_sections: [
    'quick_capture',
    'stats',
    'today_tasks',
    'upcoming_reminders',
    'upcoming_events',
    'recent_notes',
    'active_goals',
    'weekly_summary',
  ],
  updated_at: new Date().toISOString(),
};

export function loadPreferencesFromLocalStorage(): UserPreferences {
  if (typeof window === 'undefined') return { ...defaultPreferences };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...defaultPreferences };
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      ...defaultPreferences,
      ...parsed,
      dashboard_sections: Array.isArray(parsed.dashboard_sections)
        ? parsed.dashboard_sections
        : defaultPreferences.dashboard_sections,
    };
  } catch {
    return { ...defaultPreferences };
  }
}

export function savePreferencesToLocalStorage(prefs: UserPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    window.localStorage.setItem(THEME_KEY, prefs.theme);
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function clearPreferencesFromLocalStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}
