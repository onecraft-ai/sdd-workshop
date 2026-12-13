// Фича customers/enrollment — specs/customers/enrollment/spec.md
import { err, ok, type Result } from '../shared/result.ts';
import type { Actor, Clock, IdGenerator, Publish } from '../shared/runtime.ts';
import { normalizePhone, type Phone } from './phone.ts';

export type EnrollmentError = 'FORBIDDEN' | 'CONSENT_REQUIRED' | 'INVALID_PHONE';
export type LookupError = 'FORBIDDEN' | 'INVALID_PHONE' | 'GUEST_NOT_FOUND';

type Guest = {
  readonly guestId: string;
  readonly phone: Phone;
  readonly consentVersion: string;
  readonly consentGivenAt: Date;
  readonly enrolledAt: Date;
};

/** Подтверждение согласия приходит с экрана покупателя: его даёт сам гость (REG-001). */
export type Consent = {
  readonly confirmedOn: 'customer-display' | 'cashier';
  readonly version: string;
};

export type EnrollInput = { readonly phone: string; readonly consent: Consent | null };
export type Enrolled = { readonly guestId: string; readonly alreadyEnrolled: boolean };

/** Контракт для домена loyalty: только существование гостя, без номера (REQ-FTR-enrollment-006). */
export type GuestDirectory = { readonly exists: (guestId: string) => boolean };

export type Customers = GuestDirectory & {
  readonly enroll: (actor: Actor, input: EnrollInput) => Result<Enrolled, EnrollmentError>;
  readonly findByPhone: (actor: Actor, phone: string) => Result<{ guestId: string }, LookupError>;
};

export function createCustomers(deps: { clock: Clock; newId: IdGenerator; publish: Publish }): Customers {
  const byPhone = new Map<Phone, Guest>();
  const ids = new Set<string>();

  return {
    enroll(actor, input) {
      if (actor.role !== 'cashier') return err('FORBIDDEN');
      // REG-001: без согласия номер не касается хранилища.
      const consent = input.consent;
      if (consent?.confirmedOn !== 'customer-display' || consent.version.trim() === '') {
        return err('CONSENT_REQUIRED');
      }
      const phone = normalizePhone(input.phone);
      if (!phone.ok) return phone;

      const existing = byPhone.get(phone.value);
      if (existing) return ok({ guestId: existing.guestId, alreadyEnrolled: true });

      const now = deps.clock();
      const guest: Guest = {
        guestId: deps.newId(),
        phone: phone.value,
        consentVersion: consent.version,
        consentGivenAt: now,
        enrolledAt: now,
      };
      byPhone.set(guest.phone, guest);
      ids.add(guest.guestId);
      deps.publish({
        type: 'guest.enrolled',
        at: now,
        data: { guestId: guest.guestId, consentVersion: guest.consentVersion },
      });
      return ok({ guestId: guest.guestId, alreadyEnrolled: false });
    },

    findByPhone(actor, input) {
      if (actor.role !== 'cashier') return err('FORBIDDEN');
      const phone = normalizePhone(input);
      if (!phone.ok) return phone;
      const guest = byPhone.get(phone.value);
      return guest ? ok({ guestId: guest.guestId }) : err('GUEST_NOT_FOUND');
    },

    exists: (guestId) => ids.has(guestId),
  };
}
