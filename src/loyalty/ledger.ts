// Журнал баллов — ADR-002: только добавление, баланс = сумма проводок, ключ идемпотентности уникален.
export type EntryKind = 'earn' | 'redeem';

export type LedgerEntry = {
  readonly entryId: string;
  readonly guestId: string;
  readonly kind: EntryKind;
  /** Целое > 0; знак задаёт kind. */
  readonly points: number;
  readonly shopId: string;
  readonly receiptNumber: string;
  readonly idempotencyKey: string;
  readonly at: Date;
};

export type Ledger = {
  readonly byKey: (idempotencyKey: string) => LedgerEntry | undefined;
  readonly append: (entry: LedgerEntry) => void;
  readonly entriesOf: (guestId: string) => readonly LedgerEntry[];
  readonly balanceOf: (guestId: string) => number;
};

/** Ключ без разделителя-строки: «shop:1» + «x» и «shop» + «1:x» не совпадут. */
export const idempotencyKey = (kind: EntryKind, shopId: string, receiptNumber: string): string =>
  JSON.stringify([kind, shopId, receiptNumber]);

const signed = (e: LedgerEntry): number => (e.kind === 'earn' ? e.points : -e.points);

export function createLedger(): Ledger {
  const entries: LedgerEntry[] = [];
  const keys = new Map<string, LedgerEntry>();

  const balanceOf = (guestId: string): number =>
    entries.filter((e) => e.guestId === guestId).reduce((sum, e) => sum + signed(e), 0);

  return {
    byKey: (key) => keys.get(key),
    // Нарушение инварианта — ошибка программиста, а не доменный исход: вызывающий проверяет заранее.
    append(entry) {
      if (!Number.isInteger(entry.points) || entry.points <= 0) throw new Error('ledger: points must be a positive integer');
      if (keys.has(entry.idempotencyKey)) throw new Error('ledger: duplicate idempotency key');
      if (balanceOf(entry.guestId) + signed(entry) < 0) throw new Error('ledger: balance would become negative');
      entries.push(Object.freeze({ ...entry }));
      keys.set(entry.idempotencyKey, entry);
    },
    entriesOf: (guestId) => entries.filter((e) => e.guestId === guestId),
    balanceOf,
  };
}
