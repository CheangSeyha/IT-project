import { describe, it, expect } from 'vitest';
import { deadlineInfo } from '@/lib/deadline';

const now = new Date(2026, 11, 10, 15, 0, 0); // Dec 10 2026, local time
const inDays = (n: number) => new Date(2026, 11, 10 + n, 9, 0, 0).toISOString();

describe('deadlineInfo (UI-02)', () => {
  it('counts whole days left and marks under 7 as urgent', () => {
    expect(deadlineInfo(inDays(5), 'en', now)).toMatchObject({ label: '5 days left', urgent: true, closingSoon: true });
    expect(deadlineInfo(inDays(1), 'en', now).label).toBe('1 day left');
    expect(deadlineInfo(inDays(10), 'en', now)).toMatchObject({ urgent: false, closingSoon: true });
    expect(deadlineInfo(inDays(40), 'en', now)).toMatchObject({ urgent: false, closingSoon: false });
  });

  it('says Today, Closed and Rolling', () => {
    expect(deadlineInfo(inDays(0), 'en', now).label).toBe('Today');
    expect(deadlineInfo(inDays(-2), 'en', now)).toMatchObject({ label: 'Closed', closed: true });
    expect(deadlineInfo(undefined, 'en', now)).toMatchObject({ label: 'Rolling', date: '' });
  });

  it('speaks Khmer', () => {
    expect(deadlineInfo(inDays(3), 'km', now).label).toBe('នៅសល់ 3 ថ្ងៃ');
  });
});
