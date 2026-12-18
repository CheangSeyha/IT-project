// UI-20: the explore page loads the next page when the sentinel under the grid scrolls into view.
import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLoadOnScroll } from '@/hooks/useLoadOnScroll';

type Callback = (entries: Array<{ isIntersecting: boolean }>) => void;
let observers: Array<{ cb: Callback; disconnect: ReturnType<typeof vi.fn>; options?: IntersectionObserverInit }> = [];

beforeEach(() => {
  observers = [];
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      disconnect = vi.fn();
      observe = vi.fn();
      constructor(cb: Callback, options?: IntersectionObserverInit) {
        observers.push({ cb, disconnect: this.disconnect, options });
      }
    }
  );
});
afterEach(() => vi.unstubAllGlobals());

function Sentinel({ onReach, enabled }: { onReach: () => void; enabled: boolean }) {
  const ref = useLoadOnScroll<HTMLDivElement>(onReach, enabled);
  return <div ref={ref} />;
}

describe('useLoadOnScroll', () => {
  it('calls onReach once when the sentinel comes into view, with a look-ahead margin', () => {
    const onReach = vi.fn();
    render(<Sentinel onReach={onReach} enabled />);
    expect(observers).toHaveLength(1);
    expect(observers[0].options?.rootMargin).toBe('400px');

    observers[0].cb([{ isIntersecting: false }]);
    expect(onReach).not.toHaveBeenCalled();
    observers[0].cb([{ isIntersecting: true }]);
    expect(onReach).toHaveBeenCalledTimes(1);
    expect(observers[0].disconnect).toHaveBeenCalled(); // no second call until the next page renders
  });

  it('does nothing while disabled (loading, no more pages, or after an error)', () => {
    const onReach = vi.fn();
    const { rerender } = render(<Sentinel onReach={onReach} enabled={false} />);
    expect(observers).toHaveLength(0);
    rerender(<Sentinel onReach={onReach} enabled />);
    expect(observers).toHaveLength(1);
  });

  it('watches again after each page, so a tall screen keeps filling up', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(<Sentinel onReach={first} enabled />);
    rerender(<Sentinel onReach={second} enabled />);
    expect(observers).toHaveLength(2);
    expect(observers[0].disconnect).toHaveBeenCalled();
    observers[1].cb([{ isIntersecting: true }]);
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });
});
