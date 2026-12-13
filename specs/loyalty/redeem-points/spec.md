# Spec: redeem-points

Status:
- Track: full
- Authoritative: YES (GATE-PASSED 2026-12-14)
- Questions: cleared

## Проблема

Баллы мотивируют, только если ими можно платить ([REQ-HL-002](../../business/index.md)). Но программа должна
оставаться выгодной кофейне, поэтому баллами оплачивается не больше половины чека.

## Цели и не-цели

- Цели:
  - Кассир списывает баллы гостя в счёт чека; 1 балл = 1 рубль.
  - Баллами оплачивается не больше половины суммы чека.
  - Повтор запроса по тому же чеку не списывает баллы второй раз.
  - Баллов меньше, чем просят, — отказ целиком с текущим балансом (D-001).
- Не-цели:
  - Возврат баллов при отмене чека — не входит в первую версию.

## Модель

Списание — проводка `redeem` в журнале баллов ([earn-points](../earn-points/spec.md#модель), [ADR-002](../../adr/002-append-only-points-ledger.md)).
Ключ идемпотентности — `redeem` + кофейня + номер чека.

## Требования

| ID | Кратко |
|---|---|
| [REQ-FTR-redeem-points-001](requirements/REQ-001.md) | Списание и сумма к оплате деньгами |
| [REQ-FTR-redeem-points-002](requirements/REQ-002.md) | Не больше половины чека |
| [REQ-FTR-redeem-points-003](requirements/REQ-003.md) | Повтор запроса по тому же чеку |
| [REQ-FTR-redeem-points-004](requirements/REQ-004.md) | Неизвестный гость |
| [REQ-FTR-redeem-points-005](requirements/REQ-005.md) | Неверные сумма или число баллов |
| [REQ-FTR-redeem-points-006](requirements/REQ-006.md) | Списывает только кассир |
| [REQ-FTR-redeem-points-007](requirements/REQ-007.md) | Баллов меньше, чем просят (D-001) |
| [NFR-FTR-redeem-points-001](requirements/NFR-001.md) | Состав события |

## Access Model

| Действие | Кто может | Право | Может ждать согласования |
|---|---|---|---|
| Списать баллы в счёт чека | кассир кофейни, где оплачивается чек | `points.redeem` | нет |

## Events Emitted

| Событие | Когда | Данные | Кому видно |
|---|---|---|---|
| `points.redeemed` | Создана проводка списания | ровно `guestId`, `shopId`, `receiptNumber`, `points` | гость (история), аналитика сети |

## Ошибки

| Код | Когда |
|---|---|
| `FORBIDDEN` | Действие выполняет не кассир |
| `INVALID_AMOUNT` | Сумма чека или число баллов — не целое положительное |
| `GUEST_NOT_FOUND` | `guestId` не зарегистрирован |
| `LIMIT_EXCEEDED` | Баллов больше, чем половина суммы чека |
| `RECEIPT_ALREADY_USED` | По чеку уже было другое списание |
| `INSUFFICIENT_POINTS` | Баллов меньше, чем просит кассир; вместе с ошибкой — текущий баланс (D-001) |

## Граничные случаи

- Чек 155 ₽: половина — 77,50 ₽, списать можно до 77 баллов.
- Чек 300 ₽, списание 150 баллов — ровно половина, разрешено; к оплате 150 ₽.

## Источники

[REQ-HL-002](../../business/index.md), [ADR-002](../../adr/002-append-only-points-ledger.md), [D-001](../../decisions/D-001-insufficient-points.md),
[RULE-CODE-002](../../technical-rules/01-code.md), [RULE-CODE-003](../../technical-rules/01-code.md).
