import { describe, expect, it } from 'vitest';
import {
  describeRecurrence,
  expandRecurrencesInRange,
  getNextOccurrenceDate,
} from '../lib/recurrence';

describe('recurrence utilities', () => {
  it('describes human-readable recurrence rules', () => {
    expect(describeRecurrence(null)).toBe('One-time');
    expect(describeRecurrence({ frequency: 'daily', interval: 1 })).toBe('Every day');
    expect(describeRecurrence({ frequency: 'weekly', interval: 2, daysOfWeek: [1, 3] })).toBe(
      'Every 2 weeks on Mon, Wed'
    );
  });

  it('computes next daily and monthly occurrence dates', () => {
    expect(getNextOccurrenceDate('2026-12-24', { frequency: 'daily', interval: 3 })).toBe(
      '2026-12-27'
    );
    expect(getNextOccurrenceDate('2026-12-24', { frequency: 'monthly', interval: 1 })).toBe(
      '2027-01-24'
    );
  });

  it('stops recurrence after endDate', () => {
    expect(
      getNextOccurrenceDate('2026-12-24', {
        frequency: 'weekly',
        interval: 1,
        endDate: '2026-12-28',
      })
    ).toBeNull();
  });

  it('expands recurring calendar events within range', () => {
    const start = '2026-12-01T10:00:00.000Z';
    const end = '2026-12-01T11:00:00.000Z';
    const instances = expandRecurrencesInRange(
      start,
      end,
      { frequency: 'weekly', interval: 1 },
      new Date('2026-12-01T00:00:00.000Z'),
      new Date('2026-12-31T23:59:59.000Z')
    );
    expect(instances.length).toBe(5);
  });
});
