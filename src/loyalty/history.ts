// Фича loyalty/balance-history (light-трек) — specs/loyalty/balance-history/spec.md
import type { GuestDirectory } from '../customers/enrollment.ts';
import { err, ok, type Result } from '../shared/result.ts';
import type { Actor } from '../shared/runtime.ts';
import type { EntryKind, Ledger } from './ledger.ts';

export const HISTORY_LIMIT = 50;

export type HistoryLine = {
  readonly at: Date;
  readonly kind: EntryKind;
  /** Со знаком: начисление +, списание −. */
  readonly points: number;
  readonly shopId: string;
  readonly receiptNumber: string;
};
export type PointsView = { readonly balance: number; readonly history?: readonly HistoryLine[] };
export type ViewError = 'FORBIDDEN' | 'GUEST_NOT_FOUND';

export function createHistory(deps: { ledger: Ledger; guests: GuestDirectory }) {
  return function view(actor: Actor, guestId: string): Result<PointsView, ViewError> {
    // REQ-FTR-balance-history-002: гость — только свои баллы.
    if (actor.role === 'guest' && actor.guestId !== guestId) return err('FORBIDDEN');
    if (!deps.guests.exists(guestId)) return err('GUEST_NOT_FOUND');

    const balance = deps.ledger.balanceOf(guestId);
    // REQ-FTR-balance-history-003: кассиру — только баланс.
    if (actor.role === 'cashier') return ok({ balance });

    const history = deps.ledger
      .entriesOf(guestId)
      .map((e) => ({
        at: new Date(e.at), // копия: история не даёт изменить проводку (ADR-002)
        kind: e.kind,
        points: e.kind === 'earn' ? e.points : -e.points,
        shopId: e.shopId,
        receiptNumber: e.receiptNumber,
      }))
      .reverse()
      .slice(0, HISTORY_LIMIT);
    return ok({ balance, history });
  };
}
