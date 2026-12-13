// Тесты фичи loyalty/earn-points (RULE-TEST-001) и инварианты журнала (RULE-TEST-003).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEarn } from '../src/loyalty/earn.ts';
import { createLedger } from '../src/loyalty/ledger.ts';
import { cashier, fakeRuntime, guest } from './support.ts';

const setup = () => {
  const rt = fakeRuntime();
  const ledger = createLedger();
  const guests = { exists: (id: string) => id === 'g-1' || id === 'g-2' };
  return { rt, ledger, earn: createEarn({ ...rt, ledger, guests }) };
};

test('REQ-FTR-earn-points-001: 7% суммы чека, округление вниз — 349 ₽ дают 24 балла', () => {
  const { earn } = setup();
  assert.deepEqual(earn(cashier, { guestId: 'g-1', receiptNumber: 'R-1', receiptTotalKopecks: 34_900 }), {
    ok: true,
    value: { earnedPoints: 24, balance: 24 },
  });
  assert.deepEqual(earn(cashier, { guestId: 'g-1', receiptNumber: 'R-2', receiptTotalKopecks: 100_000 }), {
    ok: true,
    value: { earnedPoints: 70, balance: 94 },
  });
});

test('REQ-FTR-earn-points-002: повтор того же чека не начисляет второй раз и не публикует событие', () => {
  const { rt, ledger, earn } = setup();
  const first = earn(cashier, { guestId: 'g-1', receiptNumber: 'R-1', receiptTotalKopecks: 34_900 });
  const again = earn(cashier, { guestId: 'g-1', receiptNumber: 'R-1', receiptTotalKopecks: 34_900 });
  assert.deepEqual(again, first);
  assert.equal(ledger.entriesOf('g-1').length, 1);
  assert.equal(rt.events.length, 1);
});

test('REQ-FTR-earn-points-002: тот же номер чека в другой кофейне — другой чек', () => {
  const { ledger, earn } = setup();
  earn(cashier, { guestId: 'g-1', receiptNumber: 'R-1', receiptTotalKopecks: 34_900 });
  earn({ role: 'cashier', shopId: 'shop-2' }, { guestId: 'g-1', receiptNumber: 'R-1', receiptTotalKopecks: 34_900 });
  assert.equal(ledger.balanceOf('g-1'), 48);
});

test('REQ-FTR-earn-points-002: ключ идемпотентности не склеивает разные кофейни и чеки', () => {
  const { ledger, earn } = setup();
  earn({ role: 'cashier', shopId: 'shop:1' }, { guestId: 'g-1', receiptNumber: 'x', receiptTotalKopecks: 34_900 });
  earn({ role: 'cashier', shopId: 'shop' }, { guestId: 'g-1', receiptNumber: '1:x', receiptTotalKopecks: 34_900 });
  assert.equal(ledger.entriesOf('g-1').length, 2);
});

test('REQ-FTR-earn-points-003: меньше одного балла — 0 без проводки и события', () => {
  const { rt, ledger, earn } = setup();
  assert.deepEqual(earn(cashier, { guestId: 'g-1', receiptNumber: 'R-1', receiptTotalKopecks: 1_428 }), {
    ok: true,
    value: { earnedPoints: 0, balance: 0 },
  });
  assert.equal(ledger.entriesOf('g-1').length, 0);
  assert.equal(rt.events.length, 0);
});

test('REQ-FTR-earn-points-004: неизвестный гость — GUEST_NOT_FOUND', () => {
  const { earn } = setup();
  assert.deepEqual(earn(cashier, { guestId: 'g-404', receiptNumber: 'R-1', receiptTotalKopecks: 34_900 }), {
    ok: false,
    error: 'GUEST_NOT_FOUND',
  });
});

test('REQ-FTR-earn-points-005: сумма не целое положительное — INVALID_AMOUNT', () => {
  const { earn } = setup();
  for (const receiptTotalKopecks of [0, -100, 349.5, Number.NaN]) {
    assert.deepEqual(earn(cashier, { guestId: 'g-1', receiptNumber: 'R-1', receiptTotalKopecks }), { ok: false, error: 'INVALID_AMOUNT' });
  }
});

test('REQ-FTR-earn-points-006: начисляет только кассир, в проводке — его кофейня', () => {
  const { ledger, earn } = setup();
  assert.deepEqual(earn(guest('g-1'), { guestId: 'g-1', receiptNumber: 'R-1', receiptTotalKopecks: 34_900 }), { ok: false, error: 'FORBIDDEN' });
  earn({ role: 'cashier', shopId: 'shop-7' }, { guestId: 'g-1', receiptNumber: 'R-1', receiptTotalKopecks: 34_900 });
  assert.equal(ledger.entriesOf('g-1')[0]?.shopId, 'shop-7');
});

test('NFR-FTR-earn-points-001: событие points.earned несёт ровно guestId, shopId, receiptNumber, points', () => {
  const { rt, earn } = setup();
  earn(cashier, { guestId: 'g-1', receiptNumber: 'R-1', receiptTotalKopecks: 34_900 });
  assert.equal(rt.events[0]?.type, 'points.earned');
  assert.deepEqual(Object.keys(rt.events[0]?.data ?? {}).sort(), ['guestId', 'points', 'receiptNumber', 'shopId']);
});

test('REQ-FTR-earn-points-007: чек, уже начисленный другому гостю, — RECEIPT_ALREADY_USED без данных', () => {
  const { ledger, earn } = setup();
  earn(cashier, { guestId: 'g-1', receiptNumber: 'R-1', receiptTotalKopecks: 34_900 });
  assert.deepEqual(earn(cashier, { guestId: 'g-2', receiptNumber: 'R-1', receiptTotalKopecks: 34_900 }), {
    ok: false,
    error: 'RECEIPT_ALREADY_USED',
  });
  assert.equal(ledger.balanceOf('g-2'), 0);
});

test('ADR-002 инвариант: журнал не принимает проводку, после которой баланс стал бы отрицательным', () => {
  const ledger = createLedger();
  const entry = { entryId: 'e-1', guestId: 'g-1', kind: 'redeem', points: 1, shopId: 's', receiptNumber: 'R', idempotencyKey: 'k', at: new Date(0) } as const;
  assert.throws(() => ledger.append(entry), /negative/);
  assert.equal(ledger.balanceOf('g-1'), 0);
});

test('ADR-002 инвариант: баланс равен сумме проводок после серии начислений', () => {
  const { ledger, earn } = setup();
  const sums = [34_900, 12_000, 1_999, 99_999, 34_900];
  sums.forEach((receiptTotalKopecks, i) => earn(cashier, { guestId: 'g-1', receiptNumber: `R-${i % 4}`, receiptTotalKopecks }));
  const total = ledger.entriesOf('g-1').reduce((s, e) => s + e.points, 0);
  assert.equal(ledger.balanceOf('g-1'), total);
  assert.equal(total, 24 + 8 + 1 + 69);
});
