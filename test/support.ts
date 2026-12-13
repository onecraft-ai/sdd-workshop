// Общие фиктивные зависимости для тестов (RULE-TEST-002).
import type { Actor, DomainEvent } from '../src/shared/runtime.ts';

export function fakeRuntime(start = '2026-12-14T09:00:00Z') {
  let now = new Date(start);
  let seq = 0;
  const events: DomainEvent[] = [];
  return {
    events,
    clock: () => now,
    tick: (ms: number) => { now = new Date(now.getTime() + ms); },
    newId: () => `id-${++seq}`,
    publish: (e: DomainEvent) => { events.push(e); },
  };
}

export const cashier: Actor = { role: 'cashier', shopId: 'shop-1' };
export const guest = (guestId: string): Actor => ({ role: 'guest', guestId });
export const consent = { confirmedOn: 'customer-display', version: 'v1' } as const;
