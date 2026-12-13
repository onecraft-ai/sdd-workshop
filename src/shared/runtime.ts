// Внешние зависимости домена: время, идентификаторы, публикация событий (RULE-CODE-005).
export type Clock = () => Date;
export type IdGenerator = () => string;

export type DomainEvent = {
  readonly type: string;
  readonly at: Date;
  readonly data: Readonly<Record<string, string | number | boolean>>;
};
export type Publish = (event: DomainEvent) => void;

/** Кто выполняет действие. Роли — из Access Model спек. */
export type Actor =
  | { readonly role: 'cashier'; readonly shopId: string }
  | { readonly role: 'guest'; readonly guestId: string };
