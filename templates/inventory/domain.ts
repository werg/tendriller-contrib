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

export const deriveInventory = (view: LogReadView): Promise<Inventory> =>
  view.query('inventory', { query: 'inventory', arguments: null }) as Promise<Inventory>;

export const definition = defineApplication({
  id: 'shared-inventory', version: '4',
  commands: {
    ...pipe.commands,
    ...Object.fromEntries(Object.entries(inventoryCommands).map(([command, contract]) => [command,
      defineCommand({ ...contract, topic: 'inventory', command }),
    ])),
  },
  queries: {
    ...pipe.queries,
    ...Object.fromEntries(Object.entries(inventoryQueries).map(([query, contract]) => [query,
      defineQuery({ ...contract, topic: 'inventory', query }),
    ])),
  },
});
