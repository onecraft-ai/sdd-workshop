// Тесты фичи loyalty/balance-history (light-трек, RULE-TEST-001).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.ts';
import { HISTORY_LIMIT } from '../src/loyalty/history.ts';
import { cashier, consent, fakeRuntime, guest } from './support.ts';

const setup = () => {
  const rt = fakeRuntime();
  const app = createApp(rt);
  const enrolled = app.customers.enroll(cashier, { phone: '+79123456789', consent });
  assert.ok(enrolled.ok);
  return { rt, app, guestId: enrolled.value.guestId };
};

test('REQ-FTR-balance-history-001: гость видит баланс и историю от новых к старым', () => {
  const { rt, app, guestId } = setup();
  app.earn(cashier, { guestId, receiptNumber: 'R-1', receiptTotalKopecks: 100_000 });
  rt.tick(60_000);
  app.redeem(cashier, { guestId, receiptNumber: 'R-2', receiptTotalKopecks: 10_000, points: 30 });
  const r = app.view(guest(guestId), guestId);
  assert.ok(r.ok);
  assert.equal(r.value.balance, 40);
  assert.deepEqual(r.value.history?.map((h) => [h.kind, h.points, h.receiptNumber]), [
    ['redeem', -30, 'R-2'],
    ['earn', 70, 'R-1'],
  ]);
});

test('REQ-FTR-balance-history-002: гость не видит чужие баллы', () => {
  const { app, guestId } = setup();
  assert.deepEqual(app.view(guest('someone-else'), guestId), { ok: false, error: 'FORBIDDEN' });
});

test('REQ-FTR-balance-history-003: кассир видит только баланс; неизвестный гость — GUEST_NOT_FOUND', () => {
  const { app, guestId } = setup();
  app.earn(cashier, { guestId, receiptNumber: 'R-1', receiptTotalKopecks: 100_000 });
  assert.deepEqual(app.view(cashier, guestId), { ok: true, value: { balance: 70 } });
  assert.deepEqual(app.view(cashier, 'g-404'), { ok: false, error: 'GUEST_NOT_FOUND' });
});

test('REQ-FTR-balance-history-004: в истории последние 50 проводок, баланс — по всем', () => {
  const { app, guestId } = setup();
  for (let i = 1; i <= HISTORY_LIMIT + 5; i++) {
    app.earn(cashier, { guestId, receiptNumber: `R-${i}`, receiptTotalKopecks: 10_000 });
  }
  const r = app.view(guest(guestId), guestId);
  assert.ok(r.ok);
  assert.equal(r.value.history?.length, 50);
  assert.equal(r.value.history?.[0]?.receiptNumber, 'R-55');
  assert.equal(r.value.balance, 55 * 7);
});
