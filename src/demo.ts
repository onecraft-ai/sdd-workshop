// npm run demo — один день гостя в «Кофейне на углу».
import { randomUUID } from 'node:crypto';
import { createApp } from './app.ts';
import type { Actor } from './shared/runtime.ts';

const events: string[] = [];
const app = createApp({
  clock: () => new Date(),
  newId: randomUUID,
  publish: (e) => events.push(`${e.type} ${JSON.stringify(e.data)}`),
});
const cashier: Actor = { role: 'cashier', shopId: 'на-углу-1' };
const show = (title: string, value: unknown) => console.log(`\n▸ ${title}\n ${JSON.stringify(value)}`);

show('Регистрация без согласия гостя', app.customers.enroll(cashier, { phone: '8 912 345-67-89', consent: null }));
const enrolled = app.customers.enroll(cashier, {
  phone: '8 912 345-67-89',
  consent: { confirmedOn: 'customer-display', version: 'v1' },
});
show('Гость нажал «Согласен» на экране покупателя', enrolled);
if (!enrolled.ok) process.exit(1);
const guestId = enrolled.value.guestId;

show('Чек 349 ₽ — начисление 7%', app.earn(cashier, { guestId, receiptNumber: 'Ч-101', receiptTotalKopecks: 34_900 }));
show('Касса повторила тот же чек', app.earn(cashier, { guestId, receiptNumber: 'Ч-101', receiptTotalKopecks: 34_900 }));
show('Чек 1 200 ₽', app.earn(cashier, { guestId, receiptNumber: 'Ч-102', receiptTotalKopecks: 120_000 }));
show('Списать 90 баллов с чека 155 ₽ — больше половины', app.redeem(cashier, { guestId, receiptNumber: 'Ч-103', receiptTotalKopecks: 15_500, points: 90 }));
show('Списать 200 баллов с чека 500 ₽ — баллов не хватает (D-001)', app.redeem(cashier, { guestId, receiptNumber: 'Ч-104', receiptTotalKopecks: 50_000, points: 200 }));
show('Списать 77 баллов с чека 155 ₽', app.redeem(cashier, { guestId, receiptNumber: 'Ч-105', receiptTotalKopecks: 15_500, points: 77 }));
show('Кассир смотрит баланс', app.view(cashier, guestId));
show('Гость смотрит свои баллы', app.view({ role: 'guest', guestId }, guestId));

console.log('\n▸ События (номера телефона в них нет)');
for (const e of events) console.log(` ${e}`);
