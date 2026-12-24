import { addDays, addMonths, addWeeks, addYears, format, isAfter, isBefore, parseISO, startOfDay } from 'date-fns';
import type { RecurrenceRule } from '../types/models';

export function describeRecurrence(rule: RecurrenceRule | null): string {
  if (!rule) return 'One-time';
  const interval = Math.max(1, rule.interval || 1);
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const unitMap = {
    daily: interval === 1 ? 'day' : 'days',
    weekly: interval === 1 ? 'week' : 'weeks',
    monthly: interval === 1 ? 'month' : 'months',
    yearly: interval === 1 ? 'year' : 'years',
  };
  let text = interval === 1 ? `Every ${unitMap[rule.frequency]}` : `Every ${interval} ${unitMap[rule.frequency]}`;
  if (rule.frequency === 'weekly' && rule.daysOfWeek && rule.daysOfWeek.length > 0) {
    text += ` on ${rule.daysOfWeek.map((d) => dayNames[d]).join(', ')}`;
  }
  if (rule.endDate) {
    text += ` until ${rule.endDate}`;
  }
  return text;
}

export function getNextOccurrenceDate(baseDateStr: string, rule: RecurrenceRule): string | null {
  const interval = Math.max(1, rule.interval || 1);
  const base = parseISO(baseDateStr.length === 10 ? `${baseDateStr}T12:00:00` : baseDateStr);
  if (Number.isNaN(base.getTime())) return null;

  let next: Date;
  if (rule.frequency === 'weekly' && rule.daysOfWeek && rule.daysOfWeek.length > 0) {
    const sortedDays = [...rule.daysOfWeek].sort((a, b) => a - b);
    const currentDay = base.getDay();
    const laterInWeek = sortedDays.find((d) => d > currentDay);
    if (laterInWeek !== undefined) {
      next = addDays(base, laterInWeek - currentDay);
    } else {
      const startOfNextCycle = addWeeks(base, interval);
      const diff = sortedDays[0] - startOfNextCycle.getDay();
      next = addDays(startOfNextCycle, diff);
    }
  } else if (rule.frequency === 'daily') {
    next = addDays(base, interval);
  } else if (rule.frequency === 'weekly') {
    next = addWeeks(base, interval);
  } else if (rule.frequency === 'monthly') {
    next = addMonths(base, interval);
  } else {
    next = addYears(base, interval);
  }

  if (rule.endDate) {
    const end = parseISO(`${rule.endDate}T23:59:59`);
    if (isAfter(next, end)) return null;
  }

  return format(next, 'yyyy-MM-dd');
}

export function getNextOccurrenceIso(baseIso: string, rule: RecurrenceRule): string | null {
  const interval = Math.max(1, rule.interval || 1);
  const base = new Date(baseIso);
  if (Number.isNaN(base.getTime())) return null;

  let next: Date;
  if (rule.frequency === 'daily') next = addDays(base, interval);
  else if (rule.frequency === 'weekly') next = addWeeks(base, interval);
  else if (rule.frequency === 'monthly') next = addMonths(base, interval);
  else next = addYears(base, interval);

  if (rule.endDate) {
    const end = parseISO(`${rule.endDate}T23:59:59`);
    if (isAfter(next, end)) return null;
  }

  return next.toISOString();
}

export function expandRecurrencesInRange(
  startIso: string,
  endIso: string,
  rule: RecurrenceRule | null,
  rangeStart: Date,
  rangeEnd: Date,
  maxInstances = 90
): Array<{ start: Date; end: Date }> {
  const firstStart = new Date(startIso);
  const firstEnd = new Date(endIso);
  if (Number.isNaN(firstStart.getTime()) || Number.isNaN(firstEnd.getTime())) return [];
  const durationMs = Math.max(0, firstEnd.getTime() - firstStart.getTime());

  if (!rule) {
    if (firstEnd >= rangeStart && firstStart <= rangeEnd) {
      return [{ start: firstStart, end: firstEnd }];
    }
    return [];
  }

  const results: Array<{ start: Date; end: Date }> = [];
  const interval = Math.max(1, rule.interval || 1);
  const ruleEnd = rule.endDate ? parseISO(`${rule.endDate}T23:59:59`) : null;
  let cursor = firstStart;
  let count = 0;

  while (count < maxInstances) {
    if (ruleEnd && isAfter(cursor, ruleEnd)) break;
    if (rule.count && count >= rule.count) break;
    if (isAfter(cursor, rangeEnd)) break;

    const instanceEnd = new Date(cursor.getTime() + durationMs);
    if (!isBefore(instanceEnd, startOfDay(rangeStart))) {
      results.push({ start: cursor, end: instanceEnd });
    }

    if (rule.frequency === 'daily') cursor = addDays(cursor, interval);
    else if (rule.frequency === 'weekly') cursor = addWeeks(cursor, interval);
    else if (rule.frequency === 'monthly') cursor = addMonths(cursor, interval);
    else cursor = addYears(cursor, interval);
    count += 1;
  }

  return results;
}
