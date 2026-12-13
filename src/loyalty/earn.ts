// Фича loyalty/earn-points — specs/loyalty/earn-points/spec.md
import type { GuestDirectory } from '../customers/enrollment.ts';
import { err, ok, type Result } from '../shared/result.ts';
import type { Actor, Clock, IdGenerator, Publish } from '../shared/runtime.ts';
import { idempotencyKey, type Ledger } from './ledger.ts';

export type EarnError = 'FORBIDDEN' | 'INVALID_AMOUNT' | 'GUEST_NOT_FOUND' | 'RECEIPT_ALREADY_USED';
export type EarnInput = { readonly guestId: string; readonly receiptNumber: string; readonly receiptTotalKopecks: number };
export type Earned = { readonly earnedPoints: number; readonly balance: number };

/** 7% суммы в рублях, целочисленно, вниз: копейки × 7 / 10 000 (REQ-FTR-earn-points-001). */
export const pointsFor = (receiptTotalKopecks: number): number => Math.floor((receiptTotalKopecks * 7) / 10_000);

export function createEarn(deps: {
  ledger: Ledger;
  guests: GuestDirectory;
  clock: Clock;
  newId: IdGenerator;
  publish: Publish;
}) {
  return function earn(actor: Actor, input: EarnInput): Result<Earned, EarnError> {
    if (actor.role !== 'cashier') return err('FORBIDDEN');
    if (!Number.isInteger(input.receiptTotalKopecks) || input.receiptTotalKopecks <= 0) return err('INVALID_AMOUNT');
    if (!deps.guests.exists(input.guestId)) return err('GUEST_NOT_FOUND');

    const key = idempotencyKey('earn', actor.shopId, input.receiptNumber);
    const previous = deps.ledger.byKey(key);
    if (previous) {
      // REQ-FTR-earn-points-007: чужой чек не раскрывает ни баллов, ни баланса.
      if (previous.guestId !== input.guestId) return err('RECEIPT_ALREADY_USED');
      return ok({ earnedPoints: previous.points, balance: deps.ledger.balanceOf(input.guestId) });
    }

    const points = pointsFor(input.receiptTotalKopecks);
    if (points === 0) return ok({ earnedPoints: 0, balance: deps.ledger.balanceOf(input.guestId) });

    const at = deps.clock();
    deps.ledger.append({
      entryId: deps.newId(),
      guestId: input.guestId,
      kind: 'earn',
      points,
      shopId: actor.shopId,
      receiptNumber: input.receiptNumber,
      idempotencyKey: key,
      at,
    });
    deps.publish({
      type: 'points.earned',
      at,
      data: { guestId: input.guestId, shopId: actor.shopId, receiptNumber: input.receiptNumber, points },
    });
    return ok({ earnedPoints: points, balance: deps.ledger.balanceOf(input.guestId) });
  };
}
