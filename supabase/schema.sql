-- ============================================================
-- JSS EXAM PORTAL — SCHEMA (v3: Admin API, no email confirmation needed)
-- Run this whole file in Supabase SQL Editor once, on a fresh project.
--
-- IMPORTANT: Teachers are created via the Admin API (Service Role Key)
-- with email_confirm: true, so NO confirmation emails are ever sent.
-- The "Confirm email" setting in the dashboard can stay ON (default).
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- TEACHERS ----------
-- id is the SAME id as the matching row in Supabase's auth.users table.
create table if not exists public.teachers (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  tsc_number text unique,
  phone_number text not null unique,
  role text not null default 'teacher' check (role in ('admin','teacher')),
  created_at timestamptz not null default now()
);

-- ---------- CLASSES ----------
create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  class_teacher_id uuid references public.teachers(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------- SUBJECTS ----------
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

-- ---------- LEARNERS ----------
create table if not exists public.learners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  admission_number text not null unique,
  class_id uuid not null references public.classes(id) on delete restrict,
  created_at timestamptz not null default now()
);

-- ---------- TEACHER ASSIGNMENTS ----------
create table if not exists public.teacher_assignments (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (teacher_id, class_id, subject_id)
);

-- ---------- ACADEMIC YEARS ----------
create table if not exists public.academic_years (
  id uuid primary key default gen_random_uuid(),
  year int not null unique,
  created_at timestamptz not null default now()
);

-- ---------- EXAMS ----------
create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  term int not null check (term in (1,2,3)),
  academic_year_id uuid not null references public.academic_years(id) on delete restrict,
  locked boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- EXAM_CLASSES ----------
create table if not exists public.exam_classes (
  exam_id uuid not null references public.exams(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  primary key (exam_id, class_id)
);

-- ---------- MARKS ----------
create table if not exists public.marks (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  learner_id uuid not null references public.learners(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  score numeric not null check (score >= 0),
  entered_by uuid references public.teachers(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (exam_id, learner_id, subject_id)
);

-- ============================================================
-- HELPER FUNCTIONS
-- ============================================================
create or replace function public.current_is_admin()
returns boolean
language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.teachers where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.current_teacher_id()
returns uuid
language sql stable as $$
  select auth.uid();
$$;

-- True if the current user is the class_teacher for the class a given
-- learner belongs to. Used to scope marklist visibility to "class
-- teacher + admin", not every teacher who has ever taught any subject
-- in that class.
create or replace function public.is_class_teacher_of_learner(p_learner_id uuid)
returns boolean
language sql security definer set search_path = public stable as $$
  select exists (
    select 1
    from public.learners l
    join public.classes c on c.id = l.class_id
    where l.id = p_learner_id and c.class_teacher_id = auth.uid()
  );
$$;

-- ============================================================
-- CBC GRADING
-- ============================================================
create or replace function public.cbc_level(p_score numeric)
returns text
language sql immutable as $$
  select case
    when p_score >= 75 then 'EE'
    when p_score >= 50 then 'ME'
    when p_score >= 25 then 'AE'
    else 'BE'
  end;
$$;

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================

alter table public.teachers enable row level security;
alter table public.classes enable row level security;
alter table public.subjects enable row level security;
alter table public.learners enable row level security;
alter table public.teacher_assignments enable row level security;
alter table public.academic_years enable row level security;
alter table public.exams enable row level security;
alter table public.exam_classes enable row level security;
alter table public.marks enable row level security;

grant usage on schema public to authenticated;
grant execute on function public.current_is_admin() to authenticated;
grant execute on function public.current_teacher_id() to authenticated;
grant execute on function public.is_class_teacher_of_learner(uuid) to authenticated;
grant execute on function public.cbc_level(numeric) to authenticated;

-- ---------- teachers ----------
grant select, insert, update, delete on public.teachers to authenticated;
drop policy if exists "teachers select own or admin" on public.teachers;
create policy "teachers select own or admin" on public.teachers for select
  to authenticated using (id = auth.uid() or public.current_is_admin());
drop policy if exists "teachers insert admin only" on public.teachers;
create policy "teachers insert admin only" on public.teachers for insert
  to authenticated with check (public.current_is_admin());
drop policy if exists "teachers update admin only" on public.teachers;
create policy "teachers update admin only" on public.teachers for update
  to authenticated using (public.current_is_admin()) with check (public.current_is_admin());
drop policy if exists "teachers delete admin only" on public.teachers;
create policy "teachers delete admin only" on public.teachers for delete
  to authenticated using (public.current_is_admin());

-- ---------- classes ----------
grant select, insert, update, delete on public.classes to authenticated;
drop policy if exists "classes select all logged in" on public.classes;
create policy "classes select all logged in" on public.classes for select to authenticated using (true);
drop policy if exists "classes write admin only" on public.classes;
create policy "classes write admin only" on public.classes for all
  to authenticated using (public.current_is_admin()) with check (public.current_is_admin());

-- ---------- subjects ----------
-- Learning areas are FIXED by the CBC curriculum for this grade band.
-- Nobody — not even admin — can add, rename, or delete one through the
-- app: only SELECT is granted, and there is no write policy at all, so
-- Postgres denies every insert/update/delete regardless of role or
-- session. The only way this list changes is by editing this file.
grant select on public.subjects to authenticated;
drop policy if exists "subjects select all logged in" on public.subjects;
create policy "subjects select all logged in" on public.subjects for select to authenticated using (true);
drop policy if exists "subjects write admin only" on public.subjects;

insert into public.subjects (name) values
  ('Math'), ('English'), ('Composition'), ('Kiswahili'), ('Insha'),
  ('Pre-Tech'), ('C-A'), ('Agri'), ('CRE'), ('SST'), ('Int-Sci')
on conflict (name) do nothing;

-- ---------- learners ----------
grant select, insert, update, delete on public.learners to authenticated;
drop policy if exists "learners select all logged in" on public.learners;
create policy "learners select all logged in" on public.learners for select to authenticated using (true);
drop policy if exists "learners write admin or class teacher" on public.learners;
create policy "learners write admin or class teacher" on public.learners for all
  to authenticated
  using (
    public.current_is_admin()
    or class_id in (select id from public.classes where class_teacher_id = auth.uid())
  )
  with check (
    public.current_is_admin()
    or class_id in (select id from public.classes where class_teacher_id = auth.uid())
  );

-- ---------- teacher_assignments ----------
grant select, insert, update, delete on public.teacher_assignments to authenticated;
drop policy if exists "assignments select all logged in" on public.teacher_assignments;
create policy "assignments select all logged in" on public.teacher_assignments for select to authenticated using (true);
drop policy if exists "assignments write admin only" on public.teacher_assignments;
create policy "assignments write admin only" on public.teacher_assignments for all
  to authenticated using (public.current_is_admin()) with check (public.current_is_admin());

-- ---------- academic_years ----------
grant select, insert, update, delete on public.academic_years to authenticated;
drop policy if exists "years select all logged in" on public.academic_years;
create policy "years select all logged in" on public.academic_years for select to authenticated using (true);
drop policy if exists "years write admin only" on public.academic_years;
create policy "years write admin only" on public.academic_years for all
  to authenticated using (public.current_is_admin()) with check (public.current_is_admin());

-- ---------- exams ----------
grant select, insert, update, delete on public.exams to authenticated;
drop policy if exists "exams select all logged in" on public.exams;
create policy "exams select all logged in" on public.exams for select to authenticated using (true);
drop policy if exists "exams write admin only" on public.exams;
create policy "exams write admin only" on public.exams for all
  to authenticated using (public.current_is_admin()) with check (public.current_is_admin());

-- ---------- EXAM SUBJECT CONFIG (max marks) ----------
-- A subject's max marks are set PER EXAM, not fixed globally — e.g. Math
-- might be out of 70 for one exam and 100 for another. Set once (by the
-- assigned teacher or admin) before mark entry; every score for that
-- exam+subject is then validated against it and graded as a percentage
-- of it (see validate_mark_score() below and cbc_level()).
create table if not exists public.exam_subject_config (
  exam_id uuid not null references public.exams(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  max_marks numeric not null default 100 check (max_marks > 0),
  set_by uuid references public.teachers(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (exam_id, subject_id)
);

-- ---------- exam_classes ----------
grant select, insert, update, delete on public.exam_classes to authenticated;
drop policy if exists "exam_classes select all logged in" on public.exam_classes;
create policy "exam_classes select all logged in" on public.exam_classes for select to authenticated using (true);
drop policy if exists "exam_classes write admin only" on public.exam_classes;
create policy "exam_classes write admin only" on public.exam_classes for all
  to authenticated using (public.current_is_admin()) with check (public.current_is_admin());

-- ---------- exam_subject_config ----------
grant select, insert, update, delete on public.exam_subject_config to authenticated;
drop policy if exists "exam_subject_config select all logged in" on public.exam_subject_config;
create policy "exam_subject_config select all logged in" on public.exam_subject_config for select to authenticated using (true);
drop policy if exists "exam_subject_config write admin or assigned teacher" on public.exam_subject_config;
create policy "exam_subject_config write admin or assigned teacher" on public.exam_subject_config for all
  to authenticated
  using (
    public.current_is_admin()
    or exists (select 1 from public.teacher_assignments ta where ta.teacher_id = auth.uid() and ta.subject_id = exam_subject_config.subject_id)
  )
  with check (
    public.current_is_admin()
    or exists (select 1 from public.teacher_assignments ta where ta.teacher_id = auth.uid() and ta.subject_id = exam_subject_config.subject_id)
  );

-- A mark's score can never exceed the max marks configured for its
-- exam+subject (defaults to 100 if nobody has set one yet). This is the
-- real enforcement point — the app UI also blocks it, but this is what
-- stops a bad request or a bug in the UI from ever saving an impossible
-- score.
create or replace function public.validate_mark_score()
returns trigger
language plpgsql as $$
declare
  v_max numeric;
begin
  select max_marks into v_max from public.exam_subject_config
    where exam_id = new.exam_id and subject_id = new.subject_id;
  if v_max is null then
    v_max := 100;
  end if;
  if new.score > v_max then
    raise exception 'Score % exceeds max marks % for this subject/exam', new.score, v_max;
  end if;
  return new;
end;
$$;

drop trigger if exists marks_validate_score on public.marks;
create trigger marks_validate_score before insert or update on public.marks
  for each row execute function public.validate_mark_score();

-- English and Kiswahili are taught as one combined learning area in this
-- school's marklist (English = English + Composition, Kiswahili =
-- Kiswahili + Insha) even though they're two rows in the timetable. A
-- teacher given one half should automatically have the other, so admin
-- never has to remember to assign both.
create or replace function public.pair_learning_area_assignment()
returns trigger
language plpgsql as $$
declare
  v_partner_name text;
  v_this_name text;
  v_partner_id uuid;
begin
  select name into v_this_name from public.subjects where id = new.subject_id;
  v_partner_name := case v_this_name
    when 'English' then 'Composition'
    when 'Composition' then 'English'
    when 'Kiswahili' then 'Insha'
    when 'Insha' then 'Kiswahili'
    else null
  end;
  if v_partner_name is not null then
    select id into v_partner_id from public.subjects where name = v_partner_name;
    if v_partner_id is not null then
      insert into public.teacher_assignments (teacher_id, class_id, subject_id)
        values (new.teacher_id, new.class_id, v_partner_id)
      on conflict (teacher_id, class_id, subject_id) do nothing;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists assignments_pair_learning_area on public.teacher_assignments;
create trigger assignments_pair_learning_area after insert on public.teacher_assignments
  for each row execute function public.pair_learning_area_assignment();

-- ---------- marks ----------
-- SELECT is scoped to: admin (sees everything), the class teacher of
-- the learner the mark belongs to (sees the full marklist for their
-- own class), or the teacher who entered that specific mark (so a
-- subject teacher can see their own subject's mark-entry grid without
-- being able to browse every other subject/class's results).
grant select, insert, update, delete on public.marks to authenticated;
drop policy if exists "marks select all logged in" on public.marks;
create policy "marks select admin, class teacher, or own entries" on public.marks for select
  to authenticated using (
    public.current_is_admin()
    or entered_by = auth.uid()
    or public.is_class_teacher_of_learner(learner_id)
  );
drop policy if exists "marks write teacher or admin" on public.marks;
create policy "marks write teacher or admin" on public.marks for all
  to authenticated
  using (public.current_is_admin() or entered_by = auth.uid())
  with check (public.current_is_admin() or entered_by = auth.uid());
