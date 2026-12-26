// Optional read attaches to the page in the ONE running workspace agent. It
// never seeds schema, opens another signer, or makes browser writes depend on it.
import { attachPage } from '@tendriller/tools/workspace';
import { workspace, slugOf } from '@tendriller/kit/local';
import type { Inventory } from './domain.ts';

function readInventorySnapshot(raw: unknown): { revision: unknown; value: Inventory } {
  if (!raw || typeof raw !== 'object' || !('value' in raw)) {
    throw new Error('Unexpected inventory query response');
  }
  const record = raw as { revision?: unknown; value?: Inventory };
  if (!record.value) throw new Error('Inventory snapshot missing value');
  return { revision: record.revision, value: record.value };
}

let attached: Awaited<ReturnType<typeof attachPage>> | undefined;
let primary: unknown;
try {
  attached = await attachPage(await workspace(), slugOf(import.meta.url), { signal: AbortSignal.timeout(30000) });
  const snapshot = readInventorySnapshot(await attached.session.query('inventory', null));
  console.log(JSON.stringify({
    applicationId: attached.session.applicationId,
    revision: snapshot.revision,
    stock: snapshot.value.stock,
    catalog: snapshot.value.catalog,
    provisional: true,
    note: 'A coherent local, revisable materialization, not global exclusivity or finality. No root, keys or schema were created.',
  }, null, 2));
} catch (error) {
  primary = error;
  throw error;
} finally {
  try {
    await attached?.detach();
  } catch (cleanup) {
    if (primary !== undefined) throw new AggregateError([primary, cleanup], 'Page read and detach failed', { cause: primary });
    throw cleanup;
  }
}
