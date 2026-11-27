# Offline outbox & sync (web)

Scoped IndexedDB outbox for clinic mutations. Header chip + banner show Online / Offline / Syncing / attention.

## Supported (queued when offline or network `ApiError(0)`)

- Patient register / update
- Add to queue, vitals, queue status `WAITING` | `IN_CONSULTATION` | `CANCELLED`
- Quick prescription template create / update / delete
- Consultation finalize (`IN_CONSULTATION` + `saveConsultation`)
- Dispense + bill **only** when payment mode is `CASH` or `CARD`

## Online-only (never queued)

| Area | Why |
|------|-----|
| Auth | Session/tokens |
| Bill `BANK_TRANSFER` / `LANKA_QR` | Needs live confirmation |
| Standalone substitute (prefer bundling into cash/card finalize) | Atomic stock+bill on server |
| Inventory qty / catalog import | Stock integrity |
| Staff / Super Admin / SaaS subscription | Access & money |
| Raw queue `COMPLETED` | Comes from dispense finalize |
| PDPA export | Large download |

## How it works

1. Allowlisted call sites use `mutateOrEnqueue` (live first; enqueue on offline/network failure).
2. Outbox: IndexedDB `clinicpulse-outbox` v1, FIFO by `createdAt`.
3. Reconnect or **Sync now** runs `replayOutbox`. Hard `4xx` marks `failed` and stops; network leaves `pending`. Items are never silently dropped.
4. Auth failure mid-sync stops; queue kept locally until re-login.

## Manual test

1. Online: register, vitals, template, finalize, cash bill — unchanged.
2. DevTools Offline → register / vitals / template / finalize / **Cash or Card** bill → Offline chip + pending count; check Application → IndexedDB.
3. Offline → Bank transfer / LankaQR bill → blocked message; nothing enqueued.
4. Go Online → auto-sync or Sync now → pending clears; DB has consultation / bill / stock / `COMPLETED`.
5. Force insufficient stock on sync → failed item in banner; Retry after fix.
