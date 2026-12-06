import { capMap } from "../chat/chatMemo";

/** The fields of api.ts's OutputFile (kept DOM-free so the root typecheck and tests can import it). */
interface OutputFile { name: string; size: number; updatedAt: string }

/**
 * A ticket's outputs list, shared between the ticket panel (the Outputs count) and its chat (file cards under
 * replies): opening a ticket asks once, not once per part. `reuseMs`: a list asked for at most this long ago (or still
 * on its way) is used as is; 0 asks the board, but never more often than every GAP_MS.
 */
const recent = new Map<string, { at: number; list: Promise<OutputFile[]>; next?: Promise<OutputFile[]> }>();
/** Tickets remembered (oldest out). */
const MAX = 20;
/**
 * A busy feature updates its ticket and chat many times a second, and a big list is hundreds of KB: asks within this
 * long of the last one share a single ask when the gap ends, so the list still ends up current.
 */
export const GAP_MS = 3000;

type Fetch = (slug: string, id: string) => Promise<OutputFile[]>;

function ask(key: string, slug: string, id: string, fetchList: Fetch): Promise<OutputFile[]> {
  const list = fetchList(slug, id);
  recent.delete(key);
  recent.set(key, { at: Date.now(), list });
  capMap(recent, MAX);
  list.catch(() => {
    if (recent.get(key)?.list === list) recent.delete(key);
  });
  return list;
}

/** fetchList: asks the board (`api.outputs`; this file stays free of api.ts so tests load it). */
export function recentOutputs(fetchList: Fetch, slug: string, id: string, reuseMs = 0): Promise<OutputFile[]> {
  const key = `${slug}/${id}`;
  const hit = recent.get(key);
  if (!hit) return ask(key, slug, id, fetchList);
  const age = Date.now() - hit.at;
  if (reuseMs > 0 && age <= reuseMs) return hit.list;
  if (age >= GAP_MS) return ask(key, slug, id, fetchList);
  hit.next ??= new Promise((done) => setTimeout(done, GAP_MS - age)).then(() => ask(key, slug, id, fetchList));
  return hit.next;
}
