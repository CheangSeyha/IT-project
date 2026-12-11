import { vi } from 'vitest';

/** One fake Next router for every component test (next/navigation needs the App Router otherwise). */
export const routerMock = {
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
  back: vi.fn(),
  prefetch: vi.fn(),
  pathname: '/',
  search: '',
};
