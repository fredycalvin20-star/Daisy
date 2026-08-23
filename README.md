# Kariobangi South Primary and Junior School — Exam Portal

A full-stack exam management portal for a junior secondary school, built
on Vite + React + TypeScript + Tailwind + Supabase, modeled on the
school's real end-term mark sheets.

**This README is written for debugging.** If something breaks, the goal
is that an AI (or a human) with no prior context on this codebase can
read this file top to bottom and know exactly where to look. It
describes what the system does, how the pieces fit together, and — most
usefully — the specific things that tend to go wrong and where.

---

## 1. Stack

- **Frontend:** Vite + React 18 + TypeScript, Tailwind CSS
- **Backend:** Supabase (Postgres + Auth + Row Level Security + two Edge
  Functions — `create-teacher` and `reset-teacher-password`). There is
  no separate backend server — the frontend talks to Supabase directly,
  and every access rule lives in Postgres RLS policies, not in
  application code.
- **Exports:** `exceljs` (styled `.xlsx` with live formulas) and `docx`
  (Word export)
- **Hosting pipeline:** Supabase (DB/Auth/Functions) → GitHub → Vercel
  (frontend)

---

## 2. How login works

A teacher's login identity is **Phone Number + Password**.
`src/lib/credentials.ts` is the ONLY place that turns a phone number into
what Supabase Auth actually needs — a fake but valid-looking email
(`phoneToEmail()` → `"{phone}@jssportal.internal"`, nobody ever sees or
uses it as a real email). The password is a REAL password now, set
directly by admin — there is no formula deriving it from anything.

**Teachers cannot change their own password.** This is deliberate — one
fewer moving part that can break, per an explicit product decision. The
direct consequence: **admin must be able to reset a password**, or a
forgotten password becomes a permanent lockout. That's what the
`reset-teacher-password` Edge Function is for (see below) — treat it as
load-bearing, not optional, if this ever gets refactored.

`Login.tsx` calls `supabase.auth.signInWithPassword()` with the derived
email + the password the teacher was given. If login is broken, check
this file first — a mismatch between how a teacher's account was
CREATED (see below) and how they're trying to LOG IN is the most common
cause.

TSC Number is still collected (optional) for the school's own records —
payroll/TSC reporting — but it is NEVER used for login and is NOT
required to create a teacher.

### How an admin creates a new teacher

This does **not** happen directly from the browser. `Teachers.tsx` calls
the `create-teacher` Supabase Edge Function
(`supabase/functions/create-teacher/index.ts`), which:

1. Verifies the caller is authenticated and is an admin (checked against
   their own `teachers.role` row, server-side — can't be spoofed from
   the client)
2. Uses the Supabase **service role key** (which lives ONLY as an Edge
   Function secret, never in the frontend bundle) to call
   `auth.admin.createUser()` with the derived email and the password
   admin typed in
3. Inserts the matching row into `public.teachers` (TSC number optional)
4. If the `teachers` insert fails, it rolls back the auth user so you
   never end up with an orphaned login with no profile

### How admin resets a forgotten password

`Teachers.tsx`'s "Reset password" action calls the
`reset-teacher-password` Edge Function
(`supabase/functions/reset-teacher-password/index.ts`) — same
admin-verification pattern as `create-teacher`, then
`auth.admin.updateUserById(teacherId, { password })`. There is
deliberately no email/SMS "forgot password" flow — admin sets the new
password and communicates it to the teacher directly, matching the
"reduce moving parts" decision above.

**Why all of this is built with Edge Functions, not a direct client
call:** an earlier version of this app put the service role key in a
`VITE_`-prefixed env var, which means it shipped inside the browser
bundle to every visitor — that key bypasses Row Level Security
entirely, so anyone who opened dev tools could read or delete the whole
database. If you ever see `VITE_SUPABASE_SERVICE_ROLE_KEY` anywhere in
this codebase again, that's a live security hole — remove it
immediately. The service role key must only ever exist as an Edge
Function secret (`supabase secrets set
SUPABASE_SERVICE_ROLE_KEY=...`), and every Edge Function that uses it
must independently re-verify the caller is admin server-side, the way
both functions here do.

### Getting the very first admin account

There's a deliberate chicken-and-egg gap here: `create-teacher` only
works if the caller is ALREADY an admin, so the first admin can't be
created through the app. `supabase/seed.sql` exists specifically for
this, and only needs to be run ONCE, ever, per deployment:

1. In the Supabase Dashboard → Authentication → Users → **Add user**,
   create a user with email `<phone-number>@jssportal.internal` (must
   exactly match what `phoneToEmail()` would produce for the real phone
   number) and a real password of your choosing. Turn on "Auto Confirm
   User."
2. Copy the UUID Supabase shows for that new user.
3. Edit `supabase/seed.sql`: paste that UUID in place of the placeholder,
   and put the real phone number in place of the placeholder. Run the
   file (Dashboard → SQL Editor, or `supabase db execute`).
4. Log in at `/` with that phone number and the password from step 1 —
   that account now has `role = 'admin'` and can create every other
   teacher/admin from the Teachers page from here on.

Do **not** repeat this file for every new admin — only for the first
one. Every subsequent account (admin or teacher) goes through the
in-app "Add teacher" flow once at least one admin can log in.

**If you run `seed.sql` again by accident:** it's safe, not silently
corrupting. `teachers.id` has a foreign key to `auth.users` and
`phone_number`/`tsc_number` are unique, so the failure modes are all
loud Postgres errors, never quiet data damage — same UUID+phone twice
just re-writes the same row (`on conflict (id) do update`); a new UUID
with an already-used phone number fails on the unique constraint; the
untouched placeholder UUID fails on the foreign key. The only case that
"succeeds" on a second run is a genuinely new UUID + new phone number,
which just creates another admin the manual way — at that point use the
in-app flow instead, as above.

---

## 3. Roles and what each can see

Two roles: `admin` and `teacher`, stored in `teachers.role`.

- **Admin:** sees and manages everything — teachers, classes, learners,
  exams, the fixed learning-areas list, and every class's marklist.
- **Teacher:** sees only what they're assigned. A teacher's visible
  classes/subjects come from the `teacher_assignments` table
  (`teacher_id`, `class_id`, `subject_id`).
- **Class teacher:** a class has one `classes.class_teacher_id`. The
  full marklist and analysis for that class are visible ONLY to its
  class teacher and to admin — not to every subject teacher who happens
  to teach one subject in that class. This is enforced in TWO places, on
  purpose:
  - the UI (`Results.tsx`'s class dropdown only lists classes the
    logged-in teacher is class teacher of)
  - **the database itself**, via the `marks` table's SELECT policy (see
    §6) — this is the one that actually matters, since a UI restriction
    alone can be bypassed by anyone who can read the API directly. If a
    subject teacher reports seeing a marklist they shouldn't, the bug is
    in the `is_class_teacher_of_learner()` function or the `marks`
    SELECT policy in `schema.sql`, not in the React code.

---

## 4. The data model, and why it looks the way it does

### Learning areas (subjects) are FIXED, not admin-editable

The school's CBC learning areas for this grade band never change
mid-year. `subjects` is seeded with exactly 11 rows once, in
`schema.sql`:

```
Math, English, Composition, Kiswahili, Insha,
Pre-Tech, C-A, Agri, CRE, SST, Int-Sci
```

The database grants **SELECT only** on `subjects` — there is no INSERT/
UPDATE/DELETE policy at all, so Postgres refuses any write regardless of
role or session, even a compromised admin session or a direct API call.
`Subjects.tsx` (admin's "Learning Areas" page) is read-only by design —
if you're asked to "let admin add a subject," push back; that request
contradicts how this school's curriculum actually works, and re-enabling
writes on that table would need a real product decision, not just a
code change.

### English/Composition and Kiswahili/Insha are graded as ONE combined
area, but stored as separate subjects

The school's real mark sheet has English and Composition as two raw
score columns that combine into ONE graded column, and the same for
Kiswahili and Insha. This shape is captured in `SUBJECT_GROUPS`
(`src/types.ts`):

```
Math                       -> 1 subject,  graded alone
English  (+ Composition)   -> 2 subjects, graded as ONE combined column
Kiswahili (+ Insha)        -> 2 subjects, graded as ONE combined column
Pre-Tech, C-A, Agri,
CRE, SST, Int-Sci          -> 1 subject each, graded alone
```

This is why `src/lib/marklist.ts` has a "group" concept everywhere
instead of just iterating subjects directly. If a marklist column looks
wrong, check whether the bug is in a *group* (grading logic, in
`marklist.ts`) or in a raw *subject* (data entry, in `MarkEntry.tsx`) —
they're different layers.

**Auto-pairing:** because a teacher who teaches "English" always also
teaches "Composition" (same is true for Kiswahili/Insha), admin only
ever assigns ONE of the pair in `teacher_assignments`. A Postgres
trigger — `pair_learning_area_assignment()` in `schema.sql` — silently
inserts the matching partner subject assignment right after. The
teacher-facing UI (`MarkEntry.tsx`) then hides Composition/Insha from
the subject dropdown entirely, since they're never picked directly; a
banner tells the teacher which subject their selection also covers. If
a teacher says "I can't find Composition in my subject list" — that's
correct, expected behavior, not a bug; they should pick "English."

### Max marks are configurable PER EXAM, PER SUBJECT — not fixed at 100

A subject might be marked out of 70 for one exam and 100 for another.
This lives in `exam_subject_config` (`exam_id`, `subject_id`,
`max_marks`), set once by the assigned teacher (or admin) in
`MarkEntry.tsx` before they enter any scores for that subject+exam.
Every score is graded as **`(score / max_marks) * 100`**, never as the
raw score directly — this conversion happens in `cbcLevel()`
(`src/types.ts`) and in `buildMarklist()` (`src/lib/marklist.ts`). Two
enforcement layers again:

- the UI caps the score input at `max_marks` and shows a live percentage
  next to each row as the teacher types
- **the database** rejects any score above the configured max via the
  `validate_mark_score()` trigger on `public.marks` — this is what stops
  a bad request (buggy UI, direct API call, whatever) from ever saving
  an impossible score. If scores are somehow ending up wrong, check
  whether `exam_subject_config` actually has a row for that exam+subject
  — if not, everything defaults to "out of 100," which is probably not
  what the teacher intended.

### CBC grading thresholds

Percentage → level, always the same four bands, defined in exactly TWO
places that must stay in sync — `cbcLevel()` in `src/types.ts` (used by
the frontend) and `cbc_level()` in `schema.sql` (a Postgres function, in
case anything ever grades server-side):

```
>= 75%  -> EE  (Exceeds Expectations)  -> "E.E" in exports
>= 50%  -> ME  (Meets Expectations)    -> "M.E" in exports
>= 25%  -> AE  (Approaches Expectations) -> "A.E" in exports
<  25%  -> BE  (Below Expectations)    -> "B.E" in exports
```

If these two ever disagree, trust `schema.sql`'s trigger-adjacent logic
as the source of truth and fix `types.ts` to match, or vice versa —
just make sure they match, since a UI/export mismatch would show
teachers a different grade than what's actually stored.

---

## 5. Marklist vs. Analysis — two different views of the same data

Both live per-class (`Results.tsx`) and grade-wide across all streams
(`OverallMarklist.tsx`, e.g. all of 7A+7B+7C ranked together). Each page
has a **Marklist / Analysis tab toggle** sharing the same selected
class+exam — switching tabs never re-fetches.

- **Marklist** (`buildMarklist()`): one row per learner, ranked by grand
  total, showing each learning area's combined score + CBC grade. This
  is what the exported "MARKLIST" `.xlsx`/`.docx` mirrors.
- **Analysis** (`buildAnalysis()`): grade-DISTRIBUTION, not
  per-learner. Exactly **9 rows** (one per learning area — English and
  Kiswahili are each one row covering their combined pair; Composition
  and Insha never get their own row), columns E.E / M.E / A.E / B.E,
  and a TOTAL column that must always equal the number of learners in
  the class. If a TOTAL doesn't match the roster count, the bug is
  almost certainly a learner with no score recorded for that learning
  area yet (they're correctly excluded, since they have no level to
  count) — verify against `marks` before assuming the analysis math is
  wrong.

Both views are computed **client-side from the same `marklist.rows`** —
Analysis is derived FROM the Marklist, not from a separate query. This
is deliberate: it's structurally impossible for the two views to
disagree with each other about any one learner's grade, since Analysis
just counts what's already in the Marklist rows.

### Export files (`src/lib/exportXlsx.ts`)

Built with `exceljs` (not the plain `xlsx` package — that library can't
do cell colors or live formulas, which the school's real mark sheets
need). Two exported functions:

- `exportMarklistXlsx()` — grade cells are **live Excel formulas**, not
  pasted values, e.g. `=IF((C4/70)*100>=75,"E.E",IF(...))` — the `70`
  is that subject's actual configured max marks for that exam, baked in
  as a literal per column since it's fixed per exam+subject anyway.
  Colored via conditional-formatting-equivalent direct cell fills
  matching the grade.
- `exportAnalysisXlsx()` — the 9-row distribution table. **Cells are
  colored individually** (each count cell tinted by its own E.E/M.E/A.E/
  B.E column), NOT the whole column or header — this was a specific,
  deliberate correction after an earlier version colored the wrong
  thing. If asked to "add color" to Analysis again, re-read this before
  changing it — the ask was for per-cell coloring, not header/column
  coloring.

File naming convention: `{CLASS} {EXAM NAME} {YEAR} MARKLIST.xlsx` /
`... ANALYSIS.xlsx` for per-class, `GRADE {N} {EXAM} {YEAR} OVERALL
MARKLIST.xlsx` / `... OVERALL ANALYSIS.xlsx` for grade-wide.

---

## 6. Row Level Security (RLS) — the real access control

Every table has RLS enabled. This is the actual enforcement layer — the
React UI restricting what's shown is a courtesy, not security. If you're
debugging "why can/can't user X see Y," go straight to `schema.sql` and
find that table's policies rather than tracing through React state.

Quick reference:

| Table | Who can SELECT | Who can write |
|---|---|---|
| `subjects` | everyone logged in | **nobody** (fixed list, see §4) |
| `marks` | admin, the learner's class teacher, or whoever entered that specific mark | admin, or whoever entered it |
| `exam_subject_config` | everyone logged in | admin, or a teacher assigned to that subject |
| `teacher_assignments` | everyone logged in | admin only (writes auto-pair via trigger, see §4) |
| `classes`, `learners`, `exams`, `academic_years`, `exam_classes` | everyone logged in | admin only, except `learners` which the relevant class teacher can also write |

The `marks` SELECT policy is the one that matters most for privacy —
it's what actually stops a Math teacher from browsing another class's
full marklist. It's implemented via `is_class_teacher_of_learner()`, a
`SECURITY DEFINER` function that checks whether `auth.uid()` is the
`class_teacher_id` of the class the learner in question belongs to.

---

## 7. Design system / theme

Light glassmorphism: white/translucent frosted panels, bright maroon
(`#a3123f`) buttons, icons, and active states. Typeface is **Inter**
(loaded in `index.html`, both `font-display` and `font-body` tokens
point at it in `tailwind.config.js`) — a single clean professional
sans-serif used everywhere, headings included. An earlier version used
a decorative serif (Fraunces) whose script-style "&" glyph looked
unprofessional in running text; if anything still looks like that,
check for a stray literal `&` in JSX (write "and" instead — even a
plain font can look off with a raw ampersand in a sentence) rather than
assuming it's a font issue again.

All colors are Tailwind tokens in `tailwind.config.js` (`ink`, `paper`,
`navy`, `maroon`, `gold`, `line`) — component styling lives in
`src/styles.css` under both
`.neu-*` (older pages) and `.glass-*` (newer pages) class names, which
are defined **identically** so either can be used. If you're changing
the look, edit both selectors together or you'll get an inconsistent UI
across old vs. new pages. Do not silently rename one without updating
the other everywhere it's used — check `grep -rn "neu-\|glass-" src`
first.

**Mobile-first:** most teachers here use a phone, not a laptop or
desktop, to enter marks — this shaped real decisions, not just
responsive CSS:

- `Shell.tsx` has a **bottom tab bar** on mobile (`.bottom-nav`) as the
  primary navigation, not the sidebar — the sidebar becomes a slide-over
  reached via a "More" button. "Enter Marks" is the first/most prominent
  item for teachers, since that's the single most common action on a
  phone.
- `MarkEntry.tsx`'s grid, inputs, and buttons are sized for touch, and
  the max-marks + percentage feedback is inline so a teacher never has
  to do the percentage math themselves on a small screen.
- Wide tables (the marklist itself, 20+ columns) still scroll
  horizontally on mobile rather than being restructured into cards —
  this was a deliberate scope cut given the size of the rest of this
  build; if mobile marklist viewing becomes a real pain point, that's
  the next thing to tackle.

---

## 8. Scale

40 teacher accounts, a few hundred learners, and the resulting mark rows
are trivial load for Supabase at any tier, including the free one. This
was never a real constraint on this build and doesn't need revisiting
unless the school's size changes by an order of magnitude.

---

## 9. Where things tend to break — quick triage

- **"Login isn't working for a new teacher"** → check `credentials.ts`'s
  `phoneToEmail()` matches what `create-teacher` used; remember there's
  no derived password anymore, admin typed a real one in — if they
  forgot it, use "Reset password" (`reset-teacher-password`), don't try
  to reconstruct it.
- **"A teacher can see marks they shouldn't"** → `marks` SELECT policy /
  `is_class_teacher_of_learner()` in `schema.sql`, not React state.
- **"Grades look wrong"** → check `exam_subject_config` has the right
  `max_marks` row for that exam+subject; a missing row silently defaults
  to 100, which is a very common source of "why is this grade wrong."
- **"Analysis TOTAL doesn't match class size"** → check for learners
  with no mark recorded yet for that learning area; they're correctly
  excluded, not a bug.
- **"Composition/Insha assignment missing for a teacher"** → check the
  `pair_learning_area_assignment()` trigger fired — query
  `teacher_assignments` directly for that teacher; if the partner row is
  missing, the trigger didn't run (check it wasn't dropped/altered) or
  the subject name in `subjects` doesn't exactly match `'English'` /
  `'Composition'` / `'Kiswahili'` / `'Insha'` (the trigger matches on
  exact subject name).
- **Any TypeScript/build error mentioning `exportXlsx`, `marklist.ts`,
  or `MarklistRow`** → these three files' types must stay in sync
  (`marklist.ts` defines the shape, `exportXlsx.ts` and `exportDocx.ts`
  consume it, `Results.tsx`/`OverallMarklist.tsx` call all three) — a
  signature change in one requires updating all call sites; grep for the
  function name across `src/` before assuming a partial edit is
  complete.

---

## 10. Making common changes later

Two changes are specifically anticipated here because they were asked
about directly during this build — documenting them now so future-you
(AI or human) doesn't have to reverse-engineer the right approach.

### Changing colors / the theme

Everything is Tailwind tokens + two component-class families, nothing
else:

1. **Tokens** — `tailwind.config.js`, `theme.extend.colors`: `ink`
   (text), `paper` (backgrounds/table header rows), `navy` (secondary/
   neutral borders and text — despite the name, it's a neutral gray in
   the current light theme, not literally navy), `maroon` (primary
   brand color — buttons, active states, icons), `gold` (rarely used
   accent), `line` (border/divider color).
2. **Component classes** — `src/styles.css`: `.neu-card`/`.glass-card`,
   `.neu-input`/`.glass-input`, `.neu-btn`/`.glass-btn`,
   `.neu-btn-sm`/`.glass-btn-sm`, `.tab-btn`/`.tab-btn-active`,
   `.bottom-nav`/`.bottom-nav-item`. **Both name variants of the same
   class are intentional** (older pages use `neu-*`, newer pages use
   `glass-*`) and are defined with IDENTICAL rules — if you change one,
   change its pair in the same edit, or the app will look
   inconsistent between old and new pages. Run
   `grep -n "^\.neu-\|^\.glass-" src/styles.css` to see every pair
   before touching this file.
3. Most one-off color changes need nothing beyond step 1 — e.g. "make
   the maroon a bit darker" is a single hex edit to the `maroon` token.
   Only structural look changes (spacing, blur amount, border radius)
   need step 2.
4. The xlsx exports (`exportXlsx.ts`) have their OWN hardcoded hex
   colors for the school-name band and CBC grade fills — these are
   Excel cell fills, not CSS, so they don't follow the Tailwind tokens
   automatically. If a color change is meant to apply everywhere
   including exported files, update `BLUE`/`GRAY`/`GREEN_FILL`/etc. at
   the top of `exportXlsx.ts` too.

### Adding, removing, or renaming a learning area (subject)

This is **deliberately not a UI action** — see §4's "Learning areas are
FIXED" explanation for why (the database grants no write access on
`subjects` at all, on purpose, so this can't happen by accident or
through a compromised session). If the curriculum genuinely changes,
here's the actual procedure:

1. **Adding one:** run a one-off `insert into public.subjects (name)
   values ('New Subject Name');` directly in the Supabase SQL Editor —
   this bypasses the app entirely, which is correct, since this should
   be a rare, deliberate DBA action, not a routine one. Then decide: is
   it a standalone learning area, or does it pair with an existing one
   like English/Composition does? Add it to `SUBJECT_GROUPS` in
   `src/types.ts` accordingly (as its own single-subject group, or added
   to `subjectNames` of an existing group). If it should auto-pair with
   another subject the way English/Kiswahili do, extend the `case`
   statement in `pair_learning_area_assignment()` in `schema.sql`.
2. **Removing one:** think hard before doing this — `subjects` cascades
   (`on delete cascade`) into `marks`, `exam_subject_config`, and
   `teacher_assignments`, so deleting a subject row silently deletes
   every historical mark ever recorded for it. If old exam data must be
   kept, don't delete the row — just remove it from `SUBJECT_GROUPS` in
   `types.ts` so it stops appearing in the marklist/analysis/mark-entry
   UI going forward, and leave the DB row and its historical marks
   alone. Only actually `delete from public.subjects where name = '...'`
   if you genuinely want that subject's entire history gone.
3. **Renaming one:** `update public.subjects set name = 'New Name'
   where name = 'Old Name';` — then update the matching string(s) in
   `SUBJECT_GROUPS` in `types.ts` (and in
   `pair_learning_area_assignment()` in `schema.sql` if it was English,
   Composition, Kiswahili, or Insha — that function matches on exact
   name).
4. In every case: `SUBJECT_GROUPS` in `src/types.ts` is the single
   source of truth the whole frontend reads from (marklist columns,
   analysis rows, mark-entry dropdown) — the `subjects` DB table and
   `SUBJECT_GROUPS` must describe the same set of subjects or things
   will look inconsistent (e.g. a DB subject with no `SUBJECT_GROUPS`
   entry silently never appears anywhere in the UI).

### Anything else

For changes not covered above — new features, different report layouts,
a different grading scale, etc. — the sections above this one describe
the actual shape of the system (data model, RLS, the marklist/analysis
relationship, the export pipeline) well enough that a reasonable change
should be traceable from "what page does this affect" → "what function
computes that" → "what table backs that function." When in doubt, grep
before editing, and check whether a change needs to happen in exactly
one place or several (many things here — grading thresholds, the
subject list, the maroon color — deliberately exist in more than one
file and must be kept in sync; this README calls those out wherever
they occur above).
