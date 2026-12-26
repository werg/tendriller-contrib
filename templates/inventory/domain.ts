import { defineApplication, defineCommand, defineQuery } from '@chronolog/peer-session/browser';
import type { LogReadView } from '@chronolog/peer-session';
import { agentPipe } from '@tendriller/kit/helpers/agent-pipe';
import { sqlProposals } from '@tendriller/kit/helpers/proposals';
import { INVENTORY_REDUCER_SOURCE, inventoryCommands, inventoryQueries } from './program.ts';

const pipe = agentPipe();
const review = sqlProposals({ sqlTopic: 'inventory', module: 'app/inventory', programModule: 'app/inventory-core' });
export const imports = Object.freeze({ ...pipe.imports, ...review.imports, 'app/inventory-core': INVENTORY_REDUCER_SOURCE });
export const topics = Object.freeze({
  ...review.topics,
  ...pipe.topics,
});

export interface Bin {
  id: string;
  units: number;
  label?: string;
}

export interface Move {
  from: string;
  to: string;
  units: number;
}

export interface Inventory {
  stock: Bin[];
  transfers: Move[];
  columns: string[];
  catalog: { name: string }[];
  hasLabel: boolean;
}

export interface InventorySchemaResult {
  readonly tables?: readonly { readonly name: string; readonly type?: string }[];
  readonly columns?: readonly string[];
  readonly policies?: Record<string, unknown>;
}

export interface InventorySqlResult {
  readonly columns?: readonly string[];
  readonly rows?: readonly unknown[];
}

export const deriveInventory = (view: LogReadView): Promise<Inventory> =>
  view.query<Inventory>('inventory', { query: 'inventory', arguments: null });

export const definition = defineApplication({
  id: 'shared-inventory', version: '4',
  commands: {
    ...pipe.commands,
    initialize: defineCommand({ ...inventoryCommands.initialize, topic: 'inventory', command: 'initialize' }),
    addBin: defineCommand({ ...inventoryCommands.addBin, topic: 'inventory', command: 'addBin' }),
    setUnits: defineCommand({ ...inventoryCommands.setUnits, topic: 'inventory', command: 'setUnits' }),
    deleteBin: defineCommand({ ...inventoryCommands.deleteBin, topic: 'inventory', command: 'deleteBin' }),
    transfer: defineCommand({ ...inventoryCommands.transfer, topic: 'inventory', command: 'transfer' }),
    addLabels: defineCommand({ ...inventoryCommands.addLabels, topic: 'inventory', command: 'addLabels' }),
    setLabel: defineCommand({ ...inventoryCommands.setLabel, topic: 'inventory', command: 'setLabel' }),
    grantBinWrites: defineCommand({ ...inventoryCommands.grantBinWrites, topic: 'inventory', command: 'grantBinWrites' }),
    runUserDdl: defineCommand({ ...inventoryCommands.runUserDdl, topic: 'inventory', command: 'runUserDdl' }),
  },
  queries: {
    ...pipe.queries,
    inventory: defineQuery<typeof inventoryQueries.inventory.input, Inventory>({
      ...inventoryQueries.inventory, topic: 'inventory', query: 'inventory',
    }),
    schema: defineQuery<typeof inventoryQueries.schema.input, InventorySchemaResult>({
      ...inventoryQueries.schema, topic: 'inventory', query: 'schema',
    }),
    sql: defineQuery<typeof inventoryQueries.sql.input, InventorySqlResult>({
      ...inventoryQueries.sql, topic: 'inventory', query: 'sql',
    }),
  },
});
