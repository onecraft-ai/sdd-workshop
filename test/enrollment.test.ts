// Тесты фичи customers/enrollment. Имя теста начинается с ID требования (RULE-TEST-001).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCustomers } from '../src/customers/enrollment.ts';
import { maskPhone, normalizePhone } from '../src/customers/phone.ts';
import { cashier, consent, fakeRuntime, guest } from './support.ts';

const setup = () => {
  const rt = fakeRuntime();
  return { rt, customers: createCustomers(rt) };
};

test('REQ-FTR-enrollment-001: кассир регистрирует гостя с согласием и получает guestId', () => {
  const { rt, customers } = setup();
  const r = customers.enroll(cashier, { phone: '+79123456789', consent });
  assert.deepEqual(r, { ok: true, value: { guestId: 'id-1', alreadyEnrolled: false } });
  assert.equal(rt.events.length, 1);
  assert.equal(rt.events[0]?.type, 'guest.enrolled');
  assert.equal(rt.events[0]?.data['consentVersion'], 'v1');
});

test('REQ-FTR-enrollment-002: без согласия самого гостя — CONSENT_REQUIRED, номер не сохраняется', () => {
  const { customers } = setup();
  const attempts = [
    null,
    { confirmedOn: 'cashier', version: 'v1' } as const,
    { confirmedOn: 'customer-display', version: '  ' } as const,
  ];
  for (const c of attempts) {
    assert.deepEqual(customers.enroll(cashier, { phone: '+79123456789', consent: c }), { ok: false, error: 'CONSENT_REQUIRED' });
  }
  assert.deepEqual(customers.findByPhone(cashier, '+79123456789'), { ok: false, error: 'GUEST_NOT_FOUND' });
});

test('REQ-FTR-enrollment-003: привычные записи номера приводятся к +7XXXXXXXXXX', () => {
  for (const input of ['+79123456789', '79123456789', '89123456789', '8 (912) 345-67-89', '+7 912 345 67 89']) {
    assert.deepEqual(normalizePhone(input), { ok: true, value: '+79123456789' }, input);
  }
});

test('REQ-FTR-enrollment-003: неподходящий номер — INVALID_PHONE', () => {
  const { customers } = setup();
  for (const input of ['12345', '+19123456789', '8912345678', '+7912345678a']) {
    assert.deepEqual(customers.enroll(cashier, { phone: input, consent }), { ok: false, error: 'INVALID_PHONE' }, input);
  }
});

test('REQ-FTR-enrollment-004: повторная регистрация возвращает того же гостя без нового события', () => {
  const { rt, customers } = setup();
  customers.enroll(cashier, { phone: '+79123456789', consent });
  const again = customers.enroll(cashier, { phone: '8 912 345-67-89', consent: { confirmedOn: 'customer-display', version: 'v2' } });
  assert.deepEqual(again, { ok: true, value: { guestId: 'id-1', alreadyEnrolled: true } });
  assert.equal(rt.events.length, 1);
});

test('REQ-FTR-enrollment-005: касса находит гостя по номеру в любой записи', () => {
  const { customers } = setup();
  customers.enroll(cashier, { phone: '+79123456789', consent });
  assert.deepEqual(customers.findByPhone(cashier, '8 (912) 345-67-89'), { ok: true, value: { guestId: 'id-1' } });
  assert.deepEqual(customers.findByPhone(cashier, '+79990000000'), { ok: false, error: 'GUEST_NOT_FOUND' });
});

test('REQ-FTR-enrollment-005: искать и регистрировать может только кассир', () => {
  const { customers } = setup();
  assert.deepEqual(customers.findByPhone(guest('id-1'), '+79123456789'), { ok: false, error: 'FORBIDDEN' });
  assert.deepEqual(customers.enroll(guest('id-1'), { phone: '+79123456789', consent }), { ok: false, error: 'FORBIDDEN' });
});

test('REQ-FTR-enrollment-006: loyalty узнаёт, существует ли гость, по guestId', () => {
  const { customers } = setup();
  customers.enroll(cashier, { phone: '+79123456789', consent });
  assert.equal(customers.exists('id-1'), true);
  assert.equal(customers.exists('id-404'), false);
});

test('NFR-FTR-enrollment-001: событие несёт ровно guestId и consentVersion, наружу — только маска', () => {
  const { rt, customers } = setup();
  customers.enroll(cashier, { phone: '+79123456789', consent });
  assert.deepEqual(Object.keys(rt.events[0]?.data ?? {}).sort(), ['consentVersion', 'guestId']);
  const phone = normalizePhone('+79123456789');
  assert.ok(phone.ok);
  assert.equal(maskPhone(phone.value), '***6789');
});
