'use client';

import { useEffect, useState } from 'react';
import { getCountFromServer, type Query } from 'firebase/firestore';

/** Server-side aggregate count (1 read per 1000 docs). */
export function useCount(q: Query | null, key: string): { count: number | null; loading: boolean } {
  const [count, setCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(!!q);
  useEffect(() => {
    if (!q) return;
    let alive = true;
    setLoading(true);
    getCountFromServer(q)
      .then((s) => alive && setCount(s.data().count))
      .catch((e) => {
        console.error('[useCount]', key, e);
        if (alive) setCount(null);
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { count, loading };
}
