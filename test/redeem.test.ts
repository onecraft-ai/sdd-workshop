// Тесты фичи loyalty/redeem-points (RULE-TEST-001).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLedger } from '../src/loyalty/ledger.ts';
import { createRedeem } from '../src/loyalty/redeem.ts';
import { cashier, fakeRuntime, guest } from './support.ts';

/** Гость g-1 с балансом 100 баллов — проводкой напрямую, независимо от процента начисления. */
const setup = () => {
  const rt = fakeRuntime();
  const ledger = createLedger();
  const guests = { exists: (id: string) => id === 'g-1' || id === 'g-2' };
  ledger.append({ entryId: 'seed', guestId: 'g-1', kind: 'earn', points: 100, shopId: 'shop-1', receiptNumber: 'E-1', idempotencyKey: 'seed', at: rt.clock() });
  return { rt, ledger, redeem: createRedeem({ ...rt, ledger, guests }) };
};

test('REQ-FTR-redeem-points-001: списание N баллов — к оплате S − N ₽ и новый баланс', () => {
  const { redeem } = setup();
  assert.deepEqual(redeem(cashier, { guestId: 'g-1', receiptNumber: 'R-1', receiptTotalKopecks: 34_900, points: 40 }), {
    ok: true,
    value: { toPayKopecks: 30_900, balance: 60 },
  });
});

test('REQ-FTR-redeem-points-002: больше половины чека — LIMIT_EXCEEDED; 155 ₽ → максимум 77', () => {
  const { ledger, redeem } = setup();
  assert.deepEqual(redeem(cashier, { guestId: 'g-1', receiptNumber: 'R-1', receiptTotalKopecks: 15_500, points: 78 }), {
    ok: false,
    error: 'LIMIT_EXCEEDED',
  });
  assert.equal(ledger.balanceOf('g-1'), 100);
  assert.equal(redeem(cashier, { guestId: 'g-1', receiptNumber: 'R-1', receiptTotalKopecks: 15_500, points: 77 }).ok, true);
});

test('REQ-FTR-redeem-points-002: ровно половина чека разрешена, на балл больше — нет', () => {
  const { redeem } = setup();
  assert.deepEqual(redeem(cashier, { guestId: 'g-1', receiptNumber: 'R-1', receiptTotalKopecks: 20_000, points: 101 }), {
    ok: false,
    error: 'LIMIT_EXCEEDED',
  });
  assert.deepEqual(redeem(cashier, { guestId: 'g-1', receiptNumber: 'R-2', receiptTotalKopecks: 20_000, points: 100 }), {
    ok: true,
    value: { toPayKopecks: 10_000, balance: 0 },
  });
});

test('REQ-FTR-redeem-points-003: повтор того же запроса не списывает второй раз', () => {
  const { rt, ledger, redeem } = setup();
  const input = { guestId: 'g-1', receiptNumber: 'R-1', receiptTotalKopecks: 34_900, points: 40 };
  const first = redeem(cashier, input);
  assert.deepEqual(redeem(cashier, input), first);
  assert.equal(ledger.balanceOf('g-1'), 60);
  assert.equal(rt.events.length, 1);
});

test('REQ-FTR-redeem-points-003: другое списание по тому же чеку — RECEIPT_ALREADY_USED', () => {
  const { ledger, redeem } = setup();
  redeem(cashier, { guestId: 'g-1', receiptNumber: 'R-1', receiptTotalKopecks: 34_900, points: 40 });
  assert.deepEqual(redeem(cashier, { guestId: 'g-1', receiptNumber: 'R-1', receiptTotalKopecks: 34_900, points: 30 }), {
    ok: false,
    error: 'RECEIPT_ALREADY_USED',
  });
  assert.equal(ledger.balanceOf('g-1'), 60);
});

test('REQ-FTR-redeem-points-004: неизвестный гость — GUEST_NOT_FOUND', () => {
  const { redeem } = setup();
  assert.deepEqual(redeem(cashier, { guestId: 'g-404', receiptNumber: 'R-1', receiptTotalKopecks: 34_900, points: 10 }), {
    ok: false,
    error: 'GUEST_NOT_FOUND',
  });
});

test('REQ-FTR-redeem-points-005: сумма или число баллов не целое положительное — INVALID_AMOUNT', () => {
  const { redeem } = setup();
  for (const [receiptTotalKopecks, points] of [[0, 10], [34_900, 0], [34_900, 1.5], [-1, 10]] as const) {
    assert.deepEqual(redeem(cashier, { guestId: 'g-1', receiptNumber: 'R-1', receiptTotalKopecks, points }), {
      ok: false,
      error: 'INVALID_AMOUNT',
    });
  }
});

test('REQ-FTR-redeem-points-006: списывает только кассир, в проводке — его кофейня', () => {
  const { ledger, redeem } = setup();
  assert.deepEqual(redeem(guest('g-1'), { guestId: 'g-1', receiptNumber: 'R-1', receiptTotalKopecks: 34_900, points: 10 }), {
    ok: false,
    error: 'FORBIDDEN',
  });
  redeem({ role: 'cashier', shopId: 'shop-9' }, { guestId: 'g-1', receiptNumber: 'R-1', receiptTotalKopecks: 34_900, points: 10 });
  assert.equal(ledger.entriesOf('g-1').at(-1)?.shopId, 'shop-9');
});

test('REQ-FTR-redeem-points-007: баллов меньше, чем просят, — INSUFFICIENT_POINTS с балансом, без проводки (D-001)', () => {
  const { rt, ledger, redeem } = setup();
  assert.deepEqual(redeem(cashier, { guestId: 'g-1', receiptNumber: 'R-1', receiptTotalKopecks: 100_000, points: 101 }), {
    ok: false,
    error: { code: 'INSUFFICIENT_POINTS', balance: 100 },
  });
  assert.equal(ledger.balanceOf('g-1'), 100);
  assert.equal(rt.events.length, 0);
});

test('NFR-FTR-redeem-points-001: событие points.redeemed несёт ровно guestId, shopId, receiptNumber, points', () => {
  const { rt, redeem } = setup();
  redeem(cashier, { guestId: 'g-1', receiptNumber: 'R-1', receiptTotalKopecks: 34_900, points: 10 });
  assert.equal(rt.events[0]?.type, 'points.redeemed');
  assert.deepEqual(Object.keys(rt.events[0]?.data ?? {}).sort(), ['guestId', 'points', 'receiptNumber', 'shopId']);
});
