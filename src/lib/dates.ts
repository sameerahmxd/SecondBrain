import { formatInTimeZone, toZonedTime } from 'date-fns-tz';
import type { DateFormatOption, TimeFormatOption } from '../types/models';

export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

export function todayInTimezone(timezone = DEFAULT_TIMEZONE): string {
  try {
    return formatInTimeZone(new Date(), timezone, 'yyyy-MM-dd');
  } catch {
    return formatInTimeZone(new Date(), 'UTC', 'yyyy-MM-dd');
  }
}

export function formatDatePref(
  input: Date | string,
  dateFormat: DateFormatOption = 'DD MMM YYYY',
  timezone = DEFAULT_TIMEZONE
): string {
  const date = typeof input === 'string' ? parseDateInput(input) : input;
  if (!date || Number.isNaN(date.getTime())) return '';
  const patternMap: Record<DateFormatOption, string> = {
    'YYYY-MM-DD': 'yyyy-MM-dd',
    'DD/MM/YYYY': 'dd/MM/yyyy',
    'MM/DD/YYYY': 'MM/dd/yyyy',
    'DD MMM YYYY': 'dd MMM yyyy',
  };
  try {
    return formatInTimeZone(date, timezone, patternMap[dateFormat]);
  } catch {
    return formatInTimeZone(date, 'UTC', patternMap[dateFormat]);
  }
}

export function formatTimePref(
  input: Date | string,
  timeFormat: TimeFormatOption = '12h',
  timezone = DEFAULT_TIMEZONE
): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return '';
  const pattern = timeFormat === '24h' ? 'HH:mm' : 'h:mm a';
  try {
    return formatInTimeZone(date, timezone, pattern);
  } catch {
    return formatInTimeZone(date, 'UTC', pattern);
  }
}

export function formatDateTimePref(
  iso: string,
  dateFormat: DateFormatOption = 'DD MMM YYYY',
  timeFormat: TimeFormatOption = '12h',
  timezone = DEFAULT_TIMEZONE
): string {
  return `${formatDatePref(iso, dateFormat, timezone)} · ${formatTimePref(iso, timeFormat, timezone)}`;
}

export function formatTimeString(timeStr: string | null, timeFormat: TimeFormatOption = '12h'): string {
  if (!timeStr) return '';
  const [hStr, mStr] = timeStr.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return timeStr;
  if (timeFormat === '24h') {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
}

export function parseDateInput(value: string): Date {
  // Handle YYYY-MM-DD without UTC off-by-one shift
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  }
  return new Date(value);
}

export function getGreeting(timezone = DEFAULT_TIMEZONE): string {
  try {
    const zoned = toZonedTime(new Date(), timezone);
    const hour = zoned.getHours();
    if (hour < 5) return 'Good night';
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    if (hour < 22) return 'Good evening';
    return 'Good night';
  } catch {
    return 'Welcome back';
  }
}

export function toLocalDatetimeInputValue(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatDurationMinutes(minutes: number): string {
  if (minutes <= 0) return '0m';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function getTimezoneList(): string[] {
  const common = [
    'Asia/Kolkata',
    'UTC',
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles',
    'Europe/London',
    'Europe/Berlin',
    'Europe/Paris',
    'Asia/Dubai',
    'Asia/Singapore',
    'Asia/Tokyo',
    'Australia/Sydney',
  ];
  try {
    const supported = Intl.supportedValuesOf('timeZone');
    return Array.from(new Set([...common, ...supported]));
  } catch {
    return common;
  }
}
