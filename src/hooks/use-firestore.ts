'use client';

import { useEffect, useRef, useState } from 'react';
import {
  getDocs, limit as qLimit, onSnapshot, query, startAfter,
  type DocumentReference, type DocumentSnapshot, type Query, type QueryConstraint,
} from 'firebase/firestore';

export interface LiveState<T> { data: T; loading: boolean; error: Error | null }

/** Realtime query. Pass `null` to disable. `key` must change when the query changes. */
export function useLiveQuery<T>(q: Query | null, key: string): LiveState<T[]> {
  const [state, setState] = useState<LiveState<T[]>>({ data: [], loading: !!q, error: null });
  useEffect(() => {
    if (!q) {
      setState({ data: [], loading: false, error: null });
      return;
    }
    setState((s) => ({ ...s, loading: true, error: null }));
    return onSnapshot(
      q,
      (snap) => setState({ data: snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T), loading: false, error: null }),
      (error) => {
        console.error('[useLiveQuery]', key, error);
        setState({ data: [], loading: false, error });
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}

export function useLiveDoc<T>(ref: DocumentReference | null, key: string): LiveState<T | null> {
  const [state, setState] = useState<LiveState<T | null>>({ data: null, loading: !!ref, error: null });
  useEffect(() => {
    if (!ref) {
      setState({ data: null, loading: false, error: null });
      return;
    }
    setState((s) => ({ ...s, loading: true }));
    return onSnapshot(
      ref,
      (s) => setState({ data: s.exists() ? ({ id: s.id, ...s.data() } as T) : null, loading: false, error: null }),
      (error) => setState({ data: null, loading: false, error }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}

/** Cursor-based pagination over a Firestore query (no offset reads). */
export function useCursorPage<T>(base: Query | null, key: string, pageSize = 20) {
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [hasNext, setHasNext] = useState(false);
  const cursors = useRef<Array<DocumentSnapshot | null>>([null]);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    cursors.current = [null];
    setPage(0);
  }, [key]);

  useEffect(() => {
    if (!base) {
      setRows([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    const cursor = cursors.current[page];
    const parts: QueryConstraint[] = [qLimit(pageSize + 1)];
    if (cursor) parts.unshift(startAfter(cursor));
    getDocs(query(base, ...parts))
      .then((snap) => {
        if (cancelled) return;
        const docs = snap.docs.slice(0, pageSize);
        setRows(docs.map((d) => ({ id: d.id, ...d.data() }) as T));
        setHasNext(snap.docs.length > pageSize);
        cursors.current[page + 1] = docs[docs.length - 1] ?? null;
      })
      .catch((e) => {
        if (!cancelled) {
          console.error('[useCursorPage]', key, e);
          setError(e);
          setRows([]);
        }
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, page, pageSize, reloadTick]);

  return {
    rows, loading, error, page, hasNext,
    hasPrev: page > 0,
    next: () => hasNext && setPage((p) => p + 1),
    prev: () => setPage((p) => Math.max(0, p - 1)),
    reload: () => setReloadTick((x) => x + 1),
  };
}

/** Client-side pagination for already-loaded lists. */
export function usePaged<T>(items: T[], pageSize = 15, resetKey = '') {
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [resetKey]);
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const p = Math.min(page, pages - 1);
  return {
    rows: items.slice(p * pageSize, p * pageSize + pageSize),
    page: p, pages, total: items.length,
    hasPrev: p > 0, hasNext: p < pages - 1,
    prev: () => setPage(Math.max(0, p - 1)),
    next: () => setPage(Math.min(pages - 1, p + 1)),
  };
}

export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
