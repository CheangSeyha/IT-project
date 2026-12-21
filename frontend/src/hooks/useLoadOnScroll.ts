import { useEffect, useRef } from 'react';

/**
 * Lazy loading: calls `onReach` when the returned element (a sentinel under a list) comes near the
 * viewport. While `enabled` is false nothing happens, so callers turn it off while a page is loading,
 * when there is no next page, or after an error.
 *
 * The observer is rebuilt whenever `onReach` changes (it should change after every loaded page).
 * A fresh observer reports the current state at once, so if the sentinel is still on screen after a
 * page loads (tall screens), the next page loads too, until the screen is full.
 */
export function useLoadOnScroll<T extends Element>(onReach: () => void, enabled: boolean, rootMargin = '400px') {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const node = ref.current;
    if (!enabled || !node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting)) {
          observer.disconnect(); // one call per observer; the next render builds a new one
          onReach();
        }
      },
      { rootMargin }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [onReach, enabled, rootMargin]);

  return ref;
}
