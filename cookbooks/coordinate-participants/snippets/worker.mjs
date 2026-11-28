// Copy the shared helper from the selected service's verified first-app kit.
import sqliteWasmUrl from '@chronolog/peer-session/sqlite-cas.wasm';
import { servePageWorker } from './shared/helpers/page-worker.mjs';
import { reviewWorkspace } from './review-workspace.mjs';

const { definition, imports, topics } = reviewWorkspace();
servePageWorker({ definition, imports, topics, sqliteWasmUrl });
