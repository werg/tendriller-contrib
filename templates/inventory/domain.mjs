import { defineApplication, defineCommand, defineQuery } from '@chronolog/peer-session/browser';
import { agentPipe } from '@tendriller/kit/helpers/agent-pipe';
import { sqlProposals } from '@tendriller/kit/helpers/proposals';
import { INVENTORY_REDUCER_SOURCE, inventoryCommands, inventoryQueries } from './program.mjs';

const pipe = agentPipe();
const review = sqlProposals({ sqlTopic: 'inventory', module: 'app/inventory', programModule: 'app/inventory-core' });
export const imports = Object.freeze({ ...pipe.imports, ...review.imports, 'app/inventory-core': INVENTORY_REDUCER_SOURCE });
export const topics = Object.freeze({
  ...review.topics,
  ...pipe.topics,
});

/** @typedef {{ id: string, units: number, label?: string }} Bin */
/** @typedef {{ from: string, to: string, units: number }} Move */
/** @typedef {{ stock: Bin[], transfers: Move[], columns: string[], catalog: { name: string }[], hasLabel: boolean }} Inventory */

/** @param {import('@chronolog/peer-session').LogReadView} view */
export const deriveInventory = view => /** @type {Promise<Inventory>} */ (view.query('inventory', { query: 'inventory', arguments: null }));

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
