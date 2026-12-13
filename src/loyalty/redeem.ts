// Фича loyalty/redeem-points — specs/loyalty/redeem-points/spec.md
import type { GuestDirectory } from '../customers/enrollment.ts';
import { err, ok, type Result } from '../shared/result.ts';
import type { Actor, Clock, IdGenerator, Publish } from '../shared/runtime.ts';
import { idempotencyKey, type Ledger } from './ledger.ts';

export type RedeemError =
  | 'FORBIDDEN'
  | 'INVALID_AMOUNT'
  | 'GUEST_NOT_FOUND'
  | 'LIMIT_EXCEEDED'
  | 'RECEIPT_ALREADY_USED'
  /** D-001: отказ целиком, кассир видит доступный баланс. */
  | { readonly code: 'INSUFFICIENT_POINTS'; readonly balance: number };
export type RedeemInput = {
  readonly guestId: string;
  readonly receiptNumber: string;
  readonly receiptTotalKopecks: number;
  readonly points: number;
};
export type Redeemed = { readonly toPayKopecks: number; readonly balance: number };

const isPositiveInt = (n: number): boolean => Number.isInteger(n) && n > 0;

export function createRedeem(deps: {
  ledger: Ledger;
  guests: GuestDirectory;
  clock: Clock;
  newId: IdGenerator;
  publish: Publish;
}) {
  return function redeem(actor: Actor, input: RedeemInput): Result<Redeemed, RedeemError> {
    if (actor.role !== 'cashier') return err('FORBIDDEN');
    if (!isPositiveInt(input.receiptTotalKopecks) || !isPositiveInt(input.points)) return err('INVALID_AMOUNT');
    if (!deps.guests.exists(input.guestId)) return err('GUEST_NOT_FOUND');

    const toPayKopecks = input.receiptTotalKopecks - input.points * 100;
    const key = idempotencyKey('redeem', actor.shopId, input.receiptNumber);
    const previous = deps.ledger.byKey(key);
    if (previous) {
      // REQ-FTR-redeem-points-003: тот же запрос — тот же результат; другой — отказ.
      if (previous.guestId !== input.guestId || previous.points !== input.points) return err('RECEIPT_ALREADY_USED');
      return ok({ toPayKopecks, balance: deps.ledger.balanceOf(input.guestId) });
    }

    // REQ-FTR-redeem-points-002: N × 100 ≤ S / 2, без дробей.
    if (input.points * 100 * 2 > input.receiptTotalKopecks) return err('LIMIT_EXCEEDED');

    // REQ-FTR-redeem-points-007 (D-001): журнал не получает проводку, уводящую баланс в минус.
    const balance = deps.ledger.balanceOf(input.guestId);
    if (input.points > balance) return err({ code: 'INSUFFICIENT_POINTS', balance });

    const at = deps.clock();
    deps.ledger.append({
      entryId: deps.newId(),
      guestId: input.guestId,
      kind: 'redeem',
      points: input.points,
      shopId: actor.shopId,
      receiptNumber: input.receiptNumber,
      idempotencyKey: key,
      at,
    });
    deps.publish({
      type: 'points.redeemed',
      at,
      data: { guestId: input.guestId, shopId: actor.shopId, receiptNumber: input.receiptNumber, points: input.points },
    });
    return ok({ toPayKopecks, balance: deps.ledger.balanceOf(input.guestId) });
  };
}
