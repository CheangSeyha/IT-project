import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { routerMock } from './router-mock';

// Confetti draws on a <canvas>, which jsdom does not support.
vi.mock('canvas-confetti', () => ({ default: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => routerMock,
  usePathname: () => routerMock.pathname,
  useSearchParams: () => new URLSearchParams(routerMock.search),
}));

beforeEach(() => {
  routerMock.pathname = '/';
  routerMock.search = '';
  routerMock.push.mockReset();
  routerMock.replace.mockReset();
  routerMock.refresh.mockReset();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});
