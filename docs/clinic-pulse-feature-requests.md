# ClinicPulse feature requests — understanding & recommended fixes

Captured from product notes. Each item states how it was understood, then a recommended approach aligned with the current ClinicPulse architecture (multi-tenant Nest/Prisma API + React web app).

---

## 1. Doctor creates Assistant accounts + limit assistants per clinic

**Understood as**

- A `CLINIC_DOCTOR` (clinic owner/doctor) must be able to create `CLINIC_ASSISTANT` user accounts for their own tenant.
- There must be a configurable cap on how many assistant accounts a clinic may have (plan and/or clinic setting).
- Assistants must stay scoped to that clinic (`tenant_id`) and must not create other staff.

**Recommended fix**

1. Add clinic staff APIs (doctor/super-admin only): list users, create assistant (email + name + temp password / invite), deactivate assistant.
2. Add `maxAssistantAccounts` (or derive from subscription plan limits) on `Tenant` / plan entitlements; enforce on create.
3. Add a **Staff** section on Summary (or Settings) for doctors: invite form, seat usage (`2 / 5 assistants`), deactivate.
4. Keep existing revenue restriction (`restrictAssistantRevenue`) separate from seat limits.
5. Audit-log staff create/deactivate.

---

## 2. Known allergies, chronic conditions & suggestions

**Understood as**

- When registering/editing a patient, allergies and chronic conditions should not be free-text only.
- Users need searchable **suggestions** (typeahead) for common allergies and chronic conditions.
- Values should remain visible on queue, consultation, history, and safety checks.

**Recommended fix**

1. Introduce curated suggestion lists (local constants first; optional catalog later) for allergies and chronic conditions.
2. Reuse the existing SuggestCombobox / chip pattern from inventory on register + patient edit.
3. Keep multi-select chips; allow custom values when not in the list (with normalize/dedupe).
4. Ensure clinical safety still matches on normalized strings.
5. Optional later: tenant-level “frequently used” suggestions from past patients.

---

## 3. Patient list, details, and profile view

**Understood as**

- Beyond search-on-queue, the clinic needs a dedicated **patient directory**: list, open details, and a fuller **profile** (demographics, allergies/chronic, visit history, linked queue/bills).
- Profile should support view (and likely edit) without only living inside drawers.

**Recommended fix**

1. Add a **Patients** nav view (doctor + assistant): searchable/paginated list by name, mobile, NIC, clinic patient ID.
2. Patient profile page/panel: identity, contact, allergies/chronic, recent visits, open actions (add to queue, history, print).
3. Reuse existing patient/history services; do not duplicate clinical data models.
4. Role rules: assistants can view/register/update intake fields as today; hide sensitive revenue if restricted.
5. Deep-link from queue cards / search results into the same profile.

---

## 4. Show today’s date and time in the UI

**Understood as**

- Staff need a clear, always-visible **current clinic date and time** in the shell (not buried in a page).
- Useful for queue day context and avoiding “wrong day” mistakes.

**Recommended fix**

1. Add a compact clock in `AppHeader` (or clinic header): local date + time, updating every 30–60s.
2. Format consistently (e.g. `Fri 27 Nov 2026 · 3:38 PM`); respect light/dark theme.
3. Optional: show timezone label if clinics may span zones later.
4. Do not replace server `queueDate` logic — display only; business “today” remains API/server defined.

---

## 5. Add the Role switch feature

**Understood as**

- Doctors need a **preview / switch** between Doctor and Assistant UX to verify what assistants see (especially revenue masking).
- This should not permanently change the authenticated JWT role unless explicitly designing multi-role accounts.

**Recommended fix**

1. Formalize a **UI role preview** in app shell (not only Summary): Doctor ↔ Assistant, visible only to real `CLINIC_DOCTOR` / `SUPER_ADMIN`.
2. Real `CLINIC_ASSISTANT` users never see a switch to Doctor privileges.
3. Drive revenue hiding, exports, and staff settings from `effectiveRole = preview ?? session.role`.
4. Persist preview in `sessionStorage` for the tab; badge the header (“Viewing as Assistant”).
5. API authorization must still use real JWT role — preview is UI-only.

---

## 6. Create Quick prescription

**Understood as**

- Doctors need faster prescribing via **saved quick prescriptions** (templates / one-tap regimens), not only recent medicine chips.
- “Create” means authoring and saving new quick prescriptions, then applying them in consultation.

**Recommended fix**

1. Keep/extend `PrescriptionTemplate` APIs for create/update/delete (doctor only).
2. UI: “Save current Rx as quick prescription” + manage list (name, items, dose/freq/duration).
3. In consultation, **Quick prescription** picker applies all template lines (skip/merge duplicates already prescribed).
4. Distinguish clearly from “Quick add medicine” (single drug chips) vs “Quick prescription” (multi-drug template).
5. Tenant-scoped templates only.

---

## 7. Repeating the last prescription — choose which one to add

**Understood as**

- When repeating a prior prescription, the doctor must **select which previous Rx** (visit/date) to reuse — not silently always take the absolute latest.
- After choosing, they should be able to add all or selected lines into the current consultation.

**Recommended fix**

1. “Repeat prescription” opens a chooser: last N finalized consultations for this patient (date, diagnosis, item count).
2. Selecting one shows line items with checkboxes (default all selected).
3. Confirm merges checked items into the current Rx builder (dedupe by medicine identity; warn on conflicts).
4. Never auto-apply without confirmation when multiple histories exist.
5. Audit optional metadata: `repeatedFromConsultationId`.

---

## 8. Completed patients & live queue priority ordering

**Understood as**

- Completed visits should still appear on the live queue (for the day), typically **after** active work.
- Live queue ordering should follow **priority**, not only insert order — e.g. active statuses first, then waiting by token/time, completed/cancelled last.

**Recommended fix**

1. Define explicit sort priority, e.g.  
   `IN_CONSULTATION` → `WAITING` → `READY_FOR_DISPENSING` → `COMPLETED` → `CANCELLED`, then token / createdAt within group.
2. Apply the same order in API `getTodayQueue` and the board UI so refresh stays stable.
3. Keep Completed visible under All (and Completed filter); collapse or dim completed rows if the board gets noisy.
4. Do not remove completed from “today” automatically until day rollover.
5. Optional later: true triage priority flags (urgent/VIP) as an extra sort key.

---

## Suggested delivery order

1. **#4 Date/time** — small UX win  
2. **#5 Role switch** — clarifies assistant UX while building staff features  
3. **#2 Allergy/chronic suggestions** — safety + data quality  
4. **#8 Queue priority** — daily ops clarity  
5. **#6 / #7 Quick Rx + repeat chooser** — consultation speed  
6. **#3 Patient list/profile** — larger navigation slice  
7. **#1 Assistant accounts + seat limits** — auth/staff slice with plan entitlements  

---

## Out of scope / clarify later

- Whether assistant seat limits are per **plan** vs per **clinic override**.
- Whether role switch is preview-only (recommended) or true dual-role login.
- Whether “Quick prescription” is clinic-wide templates only or also per-doctor.
- Whether completed queue rows stay expanded all day or auto-collapse after N minutes.
