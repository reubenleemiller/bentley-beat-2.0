'use client';

import { useCallback, useState } from 'react';

const minimumDisplayMs = 650;

export function useSearchProgress() {
  const [activity, setActivity] = useState({ count: 0, revision: 0 });
  const trackSearch = useCallback(async <T,>(task: () => Promise<T>): Promise<T> => {
    const started = performance.now();
    setActivity(current => ({ count: current.count + 1, revision: current.revision + 1 }));
    try {
      return await task();
    } finally {
      const remaining = minimumDisplayMs - (performance.now() - started);
      if (remaining > 0) await new Promise<void>(resolve => window.setTimeout(resolve, remaining));
      setActivity(current => ({ ...current, count: Math.max(0, current.count - 1) }));
    }
  }, []);
  return { trackSearch, progress: activity.count ? <SearchProgress key={activity.revision} /> : null };
}

function SearchProgress() {
  return <div className="search-progress" role="progressbar" aria-label="Search in progress">
    <span className="search-progress-track" />
  </div>;
}
