import { describe, it, expect } from 'vitest';
import { cn, timeAgo, toDateInputValue, safeExternalUrl } from '@/lib/utils';

describe('cn (class name helper)', () => {
  it('joins class names', () => {
    expect(cn('px-2', 'py-1')).toBe('px-2 py-1');
  });

  it('drops falsy values', () => {
    expect(cn('a', false, null, undefined, 0 && 'b', 'c')).toBe('a c');
  });

  it('lets the later Tailwind class win on conflicts', () => {
    expect(cn('px-2', 'px-4')).toBe('px-4');
    expect(cn('text-red-500', { 'text-blue-500': true })).toBe('text-blue-500');
  });
});

describe('timeAgo', () => {
  const now = new Date('2026-11-29T12:00:00Z');
  it('reads naive API timestamps as UTC', () => {
    expect(timeAgo('2026-11-26T12:00:00', now)).toBe('3 days ago');
    expect(timeAgo('2026-11-29T11:00:00Z', now)).toBe('1 hour ago');
  });
  it('handles very recent and missing dates', () => {
    expect(timeAgo('2026-11-29T11:59:50', now)).toBe('just now');
    expect(timeAgo(undefined, now)).toBe('');
  });
});

describe('toDateInputValue', () => {
  it('keeps the date part of an ISO string', () => {
    expect(toDateInputValue('2027-01-31T23:59:59')).toBe('2027-01-31');
  });
  it('defaults to today as YYYY-MM-DD', () => {
    expect(toDateInputValue()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('safeExternalUrl', () => {
  it('allows http and https URLs', () => {
    expect(safeExternalUrl('https://opphub.kh/apply')).toBe('https://opphub.kh/apply');
    expect(safeExternalUrl('  http://example.com/path?a=1  ')).toBe('http://example.com/path?a=1');
  });

  it('rejects dangerous schemes and non-absolute URLs', () => {
    for (const bad of [
      'javascript:alert(1)',
      'JAVASCRIPT:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      '//evil.example',
      '/relative/path',
      '',
      '   ',
      null,
      undefined,
    ]) {
      expect(safeExternalUrl(bad)).toBeNull();
    }
  });
});
