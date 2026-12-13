// REQ-FTR-enrollment-003: номер в привычных записях → один вид +7XXXXXXXXXX.
// NFR-FTR-enrollment-001 / RULE-CODE-004: наружу номер показывается только маской.
import { err, ok, type Result } from '../shared/result.ts';

/** Нормализованный номер: тип без приведения `as` (RULE-CODE-001). */
export type Phone = `+7${string}`;

export function normalizePhone(input: string): Result<Phone, 'INVALID_PHONE'> {
  const compact = input.replace(/[\s()-]/g, '');
  const match = /^(?:\+7|7|8)(\d{10})$/.exec(compact);
  return match?.[1] ? ok(`+7${match[1]}` satisfies Phone) : err('INVALID_PHONE');
}

export function maskPhone(phone: Phone): string {
  return `***${phone.slice(-4)}`;
}
