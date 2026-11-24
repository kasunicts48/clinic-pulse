# ClinicPulse User Manual

ClinicPulse is a multi-tenant dispensary clinic system for Sri Lankan private clinics. Each clinic is an isolated **tenant** workspace: patients, queue, prescriptions, stock, and bills never mix across clinics.

This guide explains what you can do in the product, how each feature works day-to-day, and important edge cases (what works, what is blocked, and what to watch for).

---

## 1. Who uses ClinicPulse

| Role | Who it is | What they see |
|------|-----------|---------------|
| **Clinic Doctor** (`CLINIC_DOCTOR`) | Clinic owner / prescribing doctor after registration | Full clinical + ops workspace: Queue, Consultation, Dispensing, Inventory, Summary, Subscription billing |
| **Clinic Assistant** (`CLINIC_ASSISTANT`) | Reception / dispensary staff | Same clinic screens as doctor, but **revenue totals can be hidden** when the clinic enables “Restrict assistant revenue” |
| **Super Admin** (`SUPER_ADMIN`) | Platform operator | **Only** the Super Admin console (tenants, plans, bank transfers, master drug catalog). No clinic queue or charts |

**Important multi-tenancy rule:** every clinic record is scoped by `tenant_id`. Staff signed into Clinic A cannot see Clinic B’s patients or stock.

---

## 2. Getting started

### 2.1 Register a new clinic

From the sign-in screen, choose **Register**.

You create:

1. A new clinic tenant (name, address, phone, clinic SLMC, default consultation fee in LKR)
2. The first **doctor owner** account (full name, email, password, optional doctor SLMC)
3. A **trial subscription** so writes are allowed during the trial window

**Requirements**

- Password: at least 8 characters, including a letter and a number
- Clinic name, address, phone, and clinic SLMC are required
- Default consult fee defaults to `1500` LKR (editable)

After success you are signed in automatically as the clinic doctor.

### 2.2 Sign in

Use email + password on the **Sign in** screen.

- Wrong credentials → friendly error (not raw technical text)
- Expired / invalid session → you are signed out and must sign in again
- API / network down → message explaining the ClinicPulse server could not be reached

There is no password-reset flow in the current UI.

### 2.3 Sign out

Use **Log out** in the app header. Session tokens are cleared from the browser.

### 2.4 Theme

Light / dark theme can be toggled from the header (also available on the auth screens).

---

## 3. App layout (clinic users)

After login as doctor or assistant you get:

- **Sidebar** — Clinical: Queue & Patients, Consultation, Dispensing · Operations: Inventory, Summary, Billing
- **Header** — page title, your name/role, clinic name, logout, theme
- **Subscription banner** — trial / active / grace / expired / suspended status with **Manage billing**
- **Badges** — waiting count on Queue; ready-to-dispense count on Dispensing
- **Collapsible sidebar** — icon-only mode for more clinical space

Super Admin users only see the Super Admin nav item (no clinic clinical screens).

---

## 4. Typical clinic day (happy path)

1. Reception **searches or registers** the patient
2. Patient is **added to today’s queue** (walk-in or appointment) → gets a **token**
3. Staff record **vitals** on the board
4. Status moves to **In consultation**
5. Doctor opens **Consultation**, charts, builds Rx, acknowledges safety alerts if needed, **finalizes**
6. Visit moves to **Ready for dispensing**
7. Dispensary fills **IN_HOUSE** lines (substitutions if needed), **completes dispensing** (stock deducted for in-house), then **bills**
8. Queue can mark visit **Completed**
9. Doctor reviews **Summary** / exports if needed; pays via **Billing** when trial ends

---

## 5. Queue & Patients

**Purpose:** reception search, registration, intake vitals, and the live board for today.

### 5.1 Search patients

- Type in the search panel (debounced)
- Results are **this clinic only**
- From a result you can **Add to queue** or **View history**

### 5.2 Register patient

Opens a drawer. Capture:

- Full name, phone, address, gender, age
- Optional NIC and date of birth (DOB can auto-derive age)
- Allergy tags and chronic-condition tags (comma lists / chips)

**NIC rules (when provided)**

- Old format: 9 digits + `V`/`X` (e.g. `123456789V`)
- New format: 12 digits

Empty NIC is allowed. Invalid NIC format is rejected in the form.

**Allergies / chronic conditions** matter later: consultation safety matching uses these tags. Record them carefully (e.g. “Penicillin”, “Asthma”, “Diabetes”).

On success the patient gets a clinic patient code (e. of tenant-scoped ID).

### 5.3 Add to queue

Choose visit type:

- **WALK_IN**
- **APPOINTMENT**

Creates a **today** queue entry with a **token number** and status **WAITING**.

### 5.4 Live queue board

Shows today’s entries with filters: All / Waiting / In consult / Dispensing / Completed / Cancelled.

KPI cards: Waiting, In consultation, Ready to dispense, Completed today.

**Allowed status moves (from the board)**

| Current status | You can move to |
|----------------|-----------------|
| WAITING | IN_CONSULTATION, CANCELLED |
| IN_CONSULTATION | READY_FOR_DISPENSING, WAITING, CANCELLED |
| READY_FOR_DISPENSING | COMPLETED, IN_CONSULTATION, CANCELLED |
| COMPLETED | *(no further board moves)* |
| CANCELLED | WAITING *(re-open)* |

**Vitals editor** on each card: BP, pulse, weight (kg), temperature (°C), blood sugar.

**History drawer** shows prior visits for that patient (complaint, diagnosis, notes, vitals, Rx summary).

**Open consultation** picks the active consult patient (prefers IN_CONSULTATION, else WAITING, else first entry) and switches to the Consultation screen.

### 5.5 Role toggle on Queue

The Doctor / Assistant switch on the queue header is a **workspace preview control** for staff settings UX. It does **not** change who you are logged in as. Your real role comes from the sign-in account.

### 5.6 Queue edge cases

| Situation | What happens |
|-----------|--------------|
| No patients today | Board empty; Open consultation shows “No queue patient…” |
| Search with empty query | No search call; show empty results state |
| Patient already registered | Search and reuse; do not create duplicates casually |
| Cancelled visit | Can return to WAITING |
| Completed visit | Terminal on the board (no status buttons) |
| Session / subscription write blocked | Creates / updates may fail with a clear error — renew billing or wait for admin restore |

---

## 6. Consultation

**Purpose:** chart the visit, build a prescription, run safety checks, print, finalize to dispensing.

### 6.1 Active patient

- Prefer the patient you opened from Queue
- Else first IN_CONSULTATION, else WAITING, else first today
- If multiple queue rows exist, use the **Active patient** dropdown
- Switching patient **clears** the chart form, Rx lines, and safety acknowledgment

If today’s queue is empty, consultation shows an empty state and a return-to-queue action.

### 6.2 Chart fields

- Chief complaint
- Examination notes
- Diagnosis
- Advice
- Follow-up date
- Vitals shown from the queue entry (recorded at intake)
- Patient allergies / chronic conditions highlighted in the workspace
- Open **visit history** from the workspace

### 6.3 Quick prescription actions

- **Templates** — clinic prescription templates (condition tag + default diagnosis + Rx lines). Applying replaces current lines (confirm if lines already exist).
- **Repeat last** — loads this patient’s last prescription snapshot. Disabled when none exists. Also confirms before overwrite.

Always review after template / repeat before finalize.

### 6.4 Pediatric dose helper

Optional helper using weight (from vitals) and age. Applying adds a new Rx line to the builder; it does **not** auto-finalize.

### 6.5 Prescription builder

For each medicine line you set:

- Medicine name (autocomplete from a common dispensary list; free text allowed)
- Optional generic / strength
- Dosage, frequency (`OD`, `BD`, `TDS`, `QID`, `NOCTE`, `SOS`, `CUSTOM`), duration days
- Meal timing
- **Dispense source**
  - `IN_HOUSE` — clinic will dispense from stock later
  - `OUTSIDE_PHARMACY` — patient fills outside; **clinic stock is not deducted**
- Quantity to dispense (auto-estimated from dose × frequency × days; editable)

You can add, duplicate, or remove lines.

### 6.6 Clinical safety alerts

Alerts compare prescribed medicines against patient allergies, chronic conditions, and some age/pregnancy cautions (e.g. penicillin class, NSAIDs, sulfa, asthma + beta-blocker, pediatric aspirin).

Severity:

- **Allergy** / **Condition** — finalize is **blocked** until you tick the acknowledgment checkbox
- **Caution** — shown for awareness; does not alone block finalize

Changing the Rx list clears acknowledgment so you must re-confirm.

### 6.7 Print documents

Opens print layouts (A5/A4-style clinical print) for Rx / advice using current form + items. Printing does **not** finalize the consultation.

### 6.8 Finalize consultation

Confirm dialog → system:

1. Marks queue as IN_CONSULTATION (if needed)
2. Saves the consultation + prescription
3. Moves the visit toward dispensing readiness (`READY_FOR_DISPENSING`)

Backend finalize is designed as an **atomic** clinical/financial transaction when dispensing/billing completes later: prescription, in-house stock deduction, and bill generation must succeed together on the server side for those steps (partial success is not allowed).

**You cannot** finalize if allergy/condition alerts are unacknowledged.

### 6.9 Consultation edge cases

| Situation | What happens |
|-----------|--------------|
| No prior Rx for patient | Repeat last fails / stays unavailable |
| Empty medicine names | Safety matching skips blank lines |
| Only OUTSIDE_PHARMACY lines | Still finalizes; stock not used for those lines |
| Subscription expired / suspended | Writes blocked — finalize fails until renewed/restored |
| Leaving mid-chart | Draft is local UI state; not auto-saved until finalize |

---

## 7. Dispensing

**Purpose:** fill in-house prescriptions for visits in **READY_FOR_DISPENSING**, record substitutions, complete pick-up (stock), then bill.

### 7.1 Job list

Left list shows patients ready to dispense. Select one to see:

- Patient + token
- **IN_HOUSE** lines (must be filled from clinic stock)
- **OUTSIDE_PHARMACY** lines (informational; not stocked by clinic)
- Whether already dispensed

### 7.2 Substitution

For an IN_HOUSE line you can substitute to another in-stock medicine (preferably same generic). Requires a **reason**. The actor role toggle (Assistant / Doctor) is recorded on the substitution log.

### 7.3 Complete dispensing

Confirm → completes dispensing for that consultation:

- Deducts **loose** stock for matched IN_HOUSE items
- Does **not** deduct for OUTSIDE_PHARMACY
- Opens the **integrated bill** modal next

### 7.4 Billing (visit bill)

Bill includes:

- Consultation fee (clinic default suggested)
- Procedure charges (manual)
- Medicine subtotal (from in-house lines / prices)
- Payment mode: Cash, Card, Bank transfer, LankaQR
- Payment status: Paid / Pending / Partial
- Paid amount

Saving the bill records payment state for the visit.

### 7.5 Dispensing edge cases

| Situation | What happens |
|-----------|--------------|
| No READY_FOR_DISPENSING jobs | Empty state |
| Medicine not in inventory | Stock match may be missing; complete may fail if deduction cannot run |
| Insufficient stock | Complete dispensing should fail and roll back (no partial deduct) |
| Already dispensed | Job marked dispensed; avoid double-complete |
| Outside pharmacy only | Complete may show “none” deducted |
| Wrong actor role selected | Only affects substitution audit attribution in this UI toggle |

---

## 8. Inventory

**Purpose:** manage clinic stock with pack ↔ loose conversion, batches, expiry, and reorder alerts.

### 8.1 Stock model

Each item has:

- Generic / brand / strength / dosage form
- Batch number + expiry date
- Pack unit ↔ loose unit (e.g. STRIP → TABLET) and **loose units per pack**
- Pack quantity and **loose stock quantity**
- Reorder level (loose)
- Unit cost and selling price **per loose unit**

Pack intake converts to loose stock. IN_HOUSE dispensing deducts loose units.

### 8.2 Alerts and filters

Alert summary + table filters:

- All
- Low stock (at/below reorder)
- Expired
- Expiring ≤30 / ≤60 / ≤90 days

Search by generic, brand, strength, batch, form.

### 8.3 Add / edit stock

- **Add stock** — create a new batch/SKU with initial packs / loose
- **Edit** — adjust details and add packs / adjust loose delta

Sensitive actions use confirm dialogs where configured.

### 8.4 Import baseline catalog

Imports **active** master-catalog medicines into this clinic as inventory SKUs (existing matching batches may be skipped). Useful when stocking a new clinic. Confirm before running.

### 8.5 Inventory edge cases

| Situation | What happens |
|-----------|--------------|
| No active catalog | Import fails with a clear message |
| Duplicate / already imported | Counted as skipped |
| Expired stock still listed | Visible and filterable; clinical staff should avoid dispensing expired batches |
| Negative loose via bad edit | UI clamps pack adds to ≥0; server may reject invalid stock |

---

## 9. Clinic summary

**Purpose:** operational KPIs, stock risk, top medicines, staff visibility settings, PDPA export, audit trail.

### 9.1 Periods

Daily / Weekly / Monthly KPIs:

- Patients seen
- Consultation / medicine / total revenue (LKR)
- Top prescribed medicines (IN_HOUSE focus in period)
- Low-stock alerts
- Expiring-soon (≤90 days)

### 9.2 Restrict assistant revenue

Checkbox **Restrict assistant revenue** (default on).

When enabled and the Summary role preview is **Assistant**:

- Revenue figures show as masked (`••••`)
- Patients seen, top Rx, and stock alerts remain visible
- Banner explains the restriction

Doctor preview always sees revenue.

> The Doctor/Assistant control on Summary is a **preview of visibility rules**. Real assistants logged in with an assistant account are governed by the saved setting when using summary APIs/UI accordingly.

### 9.3 PDPA data ownership export (doctor)

Export complete clinic ownership package:

- **CSV** download
- **HTML** (opens printable view + download)
- **PDF** download

Each export is confirm-gated and append-logged as `EXPORT_DATA` in the audit log.

### 9.4 Audit log

Recent clinic audit events (doctor view): views/updates, prescriptions, stock, substitutions, exports, etc.

### 9.5 Summary edge cases

| Situation | What happens |
|-----------|--------------|
| Assistant + restrict on | Revenue hidden |
| No Rx in period | Empty top-medicines list |
| Export cancelled in confirm | Nothing downloaded, no audit entry |
| Expired subscription | Export may still be available while writes are blocked (per subscription banner: read/export remain) |

---

## 10. Subscription billing (clinic)

**Purpose:** manage the clinic’s SaaS plan (not patient visit bills).

### 10.1 Status meanings

| Status | Write clinical data? | Notes |
|--------|----------------------|-------|
| **TRIAL** | Yes | Full writes during trial window |
| **ACTIVE** | Yes | Plan in good standing |
| **GRACE_PERIOD** | Yes | Period ended; renew soon |
| **EXPIRED** | **No** | Read/export OK; renew to restore writes |
| **SUSPENDED** | **No** | Admin suspended; read/export OK until restored |

Banner always shows plan name and relevant end / grace dates. **Manage billing** jumps here.

### 10.2 What you can do

- View current subscription + plan features
- Browse available plans (`TRIAL`, `BASIC_SOLO`, `PRO_CLINIC`, …)
- **Submit bank transfer** — plan code, amount, bank reference, optional slip URL / note → creates pending payment + invoice awaiting Super Admin approval
- **Card gateway checkout** — creates a checkout session (gateway may be stubbed in development; URL opens in a new tab)
- Review payment history and invoices/receipts

### 10.3 Billing edge cases

| Situation | What happens |
|-----------|--------------|
| Transfer submitted | Status pending until Super Admin approves/rejects |
| Rejected transfer | Payment not credited; clinic stays unpaid |
| Checkout cancel | No activation |
| Expired clinic tries to register patient / finalize | API write blocked → friendly error |
| Super Admin suspends tenant | Same as suspended: writes blocked |

---

## 11. Super Admin (platform)

Only for `SUPER_ADMIN` accounts. Opening this without permission shows a clear denied message.

**Never loads clinical notes** — metadata only (clinic name, subscription, patient/visit counts, catalog, payments).

### 11.1 Tenant directory

For each clinic:

- Subscription status / plan / period end
- Patient count, visit count
- **Extend trial** (1–365 days) with confirm
- **Suspend** / **Activate** (writes on/off)
- **Use for import** — select as catalog import target

### 11.2 Plan management

- Edit monthly price
- Activate / deactivate plans for new subscriptions

### 11.3 Pending bank transfers

Approve or reject clinic-submitted transfers (with confirm). Approval can activate/renew the clinic subscription.

### 11.4 Master Sri Lankan drug catalog

- Search catalog
- Create new master drugs (units, pack→loose, suggested prices)
- Activate / deactivate items
- Select drugs and **import into a chosen tenant** as inventory SKUs (often zero stock / catalog batch)

### 11.5 Super Admin edge cases

| Situation | What happens |
|-----------|--------------|
| Non-admin session | Forbidden message |
| Suspend active clinic | Clinic staff keep read/export; clinical writes fail |
| Import with no selection | Button disabled |
| Inactive catalog drug | Cannot select for import |

---

## 12. What the system can and cannot do

### Can do

- Isolate every clinic’s clinical and financial data by tenant
- Run a rush-hour style flow: search → register → queue → vitals → consult → Rx → dispense → bill
- Flag allergy / chronic-condition Rx conflicts and require acknowledgment
- Convert pack stock to loose units and deduct only **IN_HOUSE** lines
- Substitute medicines with an audit reason + role
- Hide assistant revenue when configured
- Export PDPA ownership packages with audit trail
- Manage SaaS trial/paid lifecycle with bank transfer review
- Platform-manage tenants, plans, and shared drug catalog

### Cannot do (current product limits)

- Reset forgotten passwords from the UI
- Let assistants open Super Admin
- Let Super Admin open clinic charts or clinical notes
- Mix data across clinics (by design)
- Deduct stock for `OUTSIDE_PHARMACY` lines
- Finalize consultation past unacknowledged allergy/condition alerts
- Continue clinical **writes** when subscription is EXPIRED or SUSPENDED
- Rely on Queue/Summary/Dispensing role toggles as true login switching — they are previews / attribution helpers, not account impersonation
- Undo a finalized consultation from the board (move statuses carefully; finalize is confirm-gated)
- Use a full toast notification framework (status banners / inline alerts only)
- Automatically retry failed network calls beyond a simple query retry

---

## 13. Confirms, errors, and printing

### Confirms

Destructive or sensitive actions ask first, for example:

- Finalize consultation
- Apply template / repeat last when lines already exist
- Import catalog
- Export PDPA package
- Suspend tenant / approve-reject bank transfer

Cancel leaves the system unchanged.

### Errors

User-facing messages are mapped to plain language, for example:

- Network down → can’t reach ClinicPulse server
- 401 → session expired, sign in again
- 403 → no permission
- 404 → record not found
- 409 → conflict with existing record
- 400/422 → server validation detail when readable
- 5xx → server problem, try again

Action-specific fallbacks appear when the error is unknown (e.g. “Couldn’t finalize the consultation.”).

### Printing

Use browser print from clinical print layouts. Prefer print CSS (sidebar/header marked non-print). Good for A5/A4 Rx / advice sheets.

---

## 14. Quick reference — queue statuses

```
WAITING
  → IN_CONSULTATION  → READY_FOR_DISPENSING  → COMPLETED
  ↘ CANCELLED ⇄ WAITING
```

Consultation finalize sends the visit into the dispensing path. Dispensing completion + billing finish the money/stock side; board **Complete** closes the token for the day.

---

## 15. Glossary

| Term | Meaning |
|------|---------|
| Tenant | One clinic workspace |
| Token | Daily queue number for a visit |
| IN_HOUSE | Dispense from clinic inventory |
| OUTSIDE_PHARMACY | Patient buys elsewhere; no stock deduct |
| Loose unit | Smallest stock unit (tablet, ml, …) |
| Pack unit | Outer pack (box, strip, bottle, …) |
| PDPA export | Clinic ownership data package for compliance |
| Grace period | Short window after billing end where writes still work |
| Master catalog | Platform drug list imported into clinic inventory |

---

*This manual reflects the ClinicPulse web application behavior as implemented in the monorepo. Backend enforcement (tenant scoping, atomic finalize/dispense, subscription write locks) is required for the guarantees above; if an action fails, trust the on-screen error and subscription banner.*
