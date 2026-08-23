export interface Teacher {
  id: string;
  name: string;
  tsc_number: string | null;
  phone_number: string;
  role: "admin" | "teacher";
  created_at: string;
}

export interface SchoolClass {
  id: string;
  name: string;
  class_teacher_id: string | null;
  created_at: string;
}

export interface Subject {
  id: string;
  name: string;
  created_at: string;
}

export interface Learner {
  id: string;
  name: string;
  admission_number: string;
  class_id: string;
  created_at: string;
}

export interface TeacherAssignment {
  id: string;
  teacher_id: string;
  class_id: string;
  subject_id: string;
  created_at: string;
}

export interface AcademicYear {
  id: string;
  year: number;
  created_at: string;
}

export interface Exam {
  id: string;
  name: string;
  term: 1 | 2 | 3;
  academic_year_id: string;
  locked: boolean;
  created_at: string;
}

export interface ExamSubjectConfig {
  exam_id: string;
  subject_id: string;
  max_marks: number;
  set_by: string | null;
  updated_at: string;
}

export interface Mark {
  id: string;
  exam_id: string;
  learner_id: string;
  subject_id: string;
  score: number;
  entered_by: string | null;
  updated_at: string;
}

// School's grading system, applied to a percentage (score / max * 100):
//   >= 75  -> E.E  (Exceeds Expectations)
//   >= 50  -> M.E  (Meets Expectations)
//   >= 25  -> A.E  (Approaches Expectations)
//   else   -> B.E  (Below Expectations)
export function cbcLevel(score: number): string {
  if (score >= 75) return "EE";
  if (score >= 50) return "ME";
  if (score >= 25) return "AE";
  return "BE";
}

// The school's learning areas are fixed by the CBC curriculum for this
// grade band — they are NOT admin-editable. See supabase/schema.sql,
// where the subjects table only grants SELECT to app users; only this
// list (via the seed insert in that same file) can ever populate it.
// A group of one subject stands alone in the marklist; a group of two
// (English+Composition, Kiswahili+Insha) is combined into one graded
// column, matching the school's existing mark sheet.
export const SUBJECT_GROUPS = [
  { key: "math", label: "Math", subjectNames: ["Math"] },
  { key: "english", label: "English", subjectNames: ["English", "Composition"] },
  { key: "kiswahili", label: "Kiswahili", subjectNames: ["Kiswahili", "Insha"] },
  { key: "pre_tech", label: "Pre-Tech", subjectNames: ["Pre-Tech"] },
  { key: "c_a", label: "C-A", subjectNames: ["C-A"] },
  { key: "agri", label: "Agri", subjectNames: ["Agri"] },
  { key: "cre", label: "CRE", subjectNames: ["CRE"] },
  { key: "sst", label: "SST", subjectNames: ["SST"] },
  { key: "int_sci", label: "Int-Sci", subjectNames: ["Int-Sci"] },
];

// Flat list of the 11 real learning areas, derived from the groups above
// so there is exactly one place that defines what they are.
export const FIXED_SUBJECTS = SUBJECT_GROUPS.flatMap((g) => g.subjectNames);

export const CBC_COLORS: Record<string, string> = {
  EE: "#22c55e",
  ME: "#3b82f6",
  AE: "#f59e0b",
  BE: "#ef4444",
};

export const CBC_LABELS: Record<string, string> = {
  EE: "Exceeds Expectations",
  ME: "Meets Expectations",
  AE: "Approaches Expectations",
  BE: "Below Expectations",
};
