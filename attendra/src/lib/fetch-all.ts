import { getDocs, limit, query, startAfter, type Query, type QueryDocumentSnapshot, type QuerySnapshot } from 'firebase/firestore';

/**
 * Reads every document of a query in pages (Firestore caps a single query at 10,000 docs).
 * `max` protects the browser from unbounded reads.
 */
export async function getAllDocs<T>(q: Query, max = 50_000, pageSize = 5_000): Promise<T[]> {
  const out: T[] = [];
  let cursor: QueryDocumentSnapshot | null = null;
  while (out.length < max) {
    const take = Math.min(pageSize, max - out.length);
    const snap: QuerySnapshot = await getDocs(cursor ? query(q, startAfter(cursor), limit(take)) : query(q, limit(take)));
    snap.docs.forEach((d) => out.push({ id: d.id, ...d.data() } as T));
    if (snap.docs.length < take) break;
    cursor = snap.docs[snap.docs.length - 1];
  }
  return out;
}
