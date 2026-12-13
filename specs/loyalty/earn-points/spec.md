# Spec: earn-points

Status:
- Track: full
- Authoritative: YES (GATE-PASSED 2026-12-14)
- Re-gate history: 2026-12-14 authority revoked (REQ-HL-001: 5% → 7%) -> 2026-12-14 re-gate passed
- Questions: cleared

## Проблема

Гостю нужна причина вернуться: баллы с каждой покупки ([REQ-HL-001](../../business/index.md)). Касса сообщает
об оплаченном чеке, система начисляет баллы. Ошибка в начислении — это претензия гостя, поэтому каждое
начисление записывается в журнал и объяснимо ([ADR-002](../../adr/002-append-only-points-ledger.md)).

## Цели и не-цели

- Цели:
  - Начислять 7% суммы чека целыми баллами ([REQ-HL-001](../../business/index.md)).
  - Повтор сообщения о том же чеке не начисляет баллы второй раз.
- Не-цели:
  - Списание баллов — фича `redeem-points`.
  - Отмена начисления при возврате чека — не входит в первую версию.

## Модель

### `LedgerEntry` (проводка журнала баллов)

| Поле | Тип | Правило |
|---|---|---|
| `entryId` | строка | Выдаёт система |
| `guestId` | строка | Гость из `customers` ([REQ-FTR-enrollment-006](../../customers/enrollment/requirements/REQ-006.md)) |
| `kind` | `earn` \| `redeem` | В этой фиче — `earn` |
| `points` | целое > 0 | Сколько баллов; знак задаёт `kind` |
| `shopId`, `receiptNumber` | строки | Кофейня и номер чека |
| `idempotencyKey` | строка | `kind` + `shopId` + `receiptNumber`; уникален в журнале |
| `at` | время | Когда проводка создана |

Инварианты журнала — по [ADR-002](../../adr/002-append-only-points-ledger.md): только добавление, баланс —
сумма проводок, баланс не отрицательный, один ключ идемпотентности — одна проводка.

## Требования

| ID | Кратко |
|---|---|
| [REQ-FTR-earn-points-001](requirements/REQ-001.md) | 7% суммы чека с округлением вниз |
| [REQ-FTR-earn-points-002](requirements/REQ-002.md) | Повтор чека не начисляет второй раз |
| [REQ-FTR-earn-points-003](requirements/REQ-003.md) | Ноль баллов — без проводки |
| [REQ-FTR-earn-points-004](requirements/REQ-004.md) | Неизвестный гость |
| [REQ-FTR-earn-points-005](requirements/REQ-005.md) | Неверная сумма |
| [REQ-FTR-earn-points-006](requirements/REQ-006.md) | Начисляет только кассир, кофейня — его |
| [REQ-FTR-earn-points-007](requirements/REQ-007.md) | Чек уже начислен другому гостю |
| [NFR-FTR-earn-points-001](requirements/NFR-001.md) | Состав события |

## Access Model

| Действие | Кто может | Право | Может ждать согласования |
|---|---|---|---|
| Начислить баллы за чек | кассир кофейни, где оплачен чек | `points.earn` | нет |

## Events Emitted

| Событие | Когда | Данные | Кому видно |
|---|---|---|---|
| `points.earned` | Создана проводка начисления | ровно `guestId`, `shopId`, `receiptNumber`, `points` | гость (история), аналитика сети |

## Ошибки

| Код | Когда |
|---|---|
| `GUEST_NOT_FOUND` | `guestId` не зарегистрирован |
| `INVALID_AMOUNT` | Сумма не целое положительное число копеек |
| `FORBIDDEN` | Действие выполняет не кассир |
| `RECEIPT_ALREADY_USED` | По этому чеку баллы уже начислены другому гостю |

## Граничные случаи

- Чек 349 ₽ → 24 балла (7% = 24,43, округление вниз по [RULE-CODE-003](../../technical-rules/01-code.md)).
- Чек 14,28 ₽ → 0 баллов, проводки нет (REQ-003); с 14,29 ₽ — 1 балл.
- Тот же номер чека в разных кофейнях — разные чеки.
- Часть чека оплачена баллами — баллы всё равно начисляются на всю сумму чека (REQ-HL-001 говорит о сумме чека).

## Источники

[REQ-HL-001](../../business/index.md), [NFR-HL-001](../../business/index.md), [ADR-002](../../adr/002-append-only-points-ledger.md),
[RULE-CODE-003](../../technical-rules/01-code.md), [RULE-TEST-003](../../technical-rules/02-testing.md).
