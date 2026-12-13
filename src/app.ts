// Сборка модулей «Зёрнышек»: домены связываются через контракты, а не через общее состояние.
import { createCustomers } from './customers/enrollment.ts';
import { createEarn } from './loyalty/earn.ts';
import { createHistory } from './loyalty/history.ts';
import { createLedger } from './loyalty/ledger.ts';
import { createRedeem } from './loyalty/redeem.ts';
import type { Clock, IdGenerator, Publish } from './shared/runtime.ts';

export function createApp(deps: { clock: Clock; newId: IdGenerator; publish: Publish }) {
  const customers = createCustomers(deps);
  const ledger = createLedger();
  const guests = { exists: customers.exists };
  return {
    customers,
    earn: createEarn({ ...deps, ledger, guests }),
    redeem: createRedeem({ ...deps, ledger, guests }),
    view: createHistory({ ledger, guests }),
  };
}
