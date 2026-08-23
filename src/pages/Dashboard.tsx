import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import { Exam, SchoolClass, Teacher, TeacherAssignment, Subject } from "../types";

export default function Dashboard() {
  const { user } = useAuth();
  if (user?.role === "admin") return <AdminDashboard />;
  return <TeacherDashboard />;
}

// ============================================================
// ADMIN DASHBOARD
// ============================================================
function AdminDashboard() {
  const { user } = useAuth();
  const [teacherCount, setTeacherCount] = useState(0);
  const [learnerCount, setLearnerCount] = useState(0);
  const [exams, setExams] = useState<Exam[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [examClasses, setExamClasses] = useState<{ exam_id: string; class_id: string }[]>([]);
  const [selectedExamId, setSelectedExamId] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    if (!supabase) return;
    setLoading(true);
    const [t, l, e, c, ec] = await Promise.all([
      supabase.from("teachers").select("*"),
      supabase.from("learners").select("id", { count: "exact", head: true }),
      supabase.from("exams").select("*").order("created_at", { ascending: false }),
      supabase.from("classes").select("*").order("name"),
      supabase.from("exam_classes").select("*"),
    ]);
    setTeacherCount(Array.isArray(t.data) ? t.data.length : 0);
    setLearnerCount(l.count || 0);
    const examList = e.data || [];
    setExams(examList);
    setClasses(c.data || []);
    setExamClasses(ec.data || []);
    if (!selectedExamId && examList.length) setSelectedExamId(examList.find((x) => !x.locked)?.id || examList[0].id);
    setLoading(false);
  }

  const openExamsCount = exams.filter((e) => !e.locked).length;

  return (
    <div>
      <section className="mb-6 sm:mb-8">
        <p className="neu-eyebrow">Good day</p>
        <h1 className="font-display text-2xl sm:text-3xl text-ink mt-1">{user?.name}.</h1>
        <p className="text-sm text-ink/60 mt-1">Manage examinations, marks and results from one place.</p>
      </section>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-6">
        <div className="neu-card p-4 sm:p-5 neu-accent-top">
          <div className="font-display text-2xl sm:text-3xl text-navy">{loading ? "—" : teacherCount}</div>
          <div className="text-xs text-ink/50 mt-1">Teachers</div>
        </div>
        <div className="neu-card p-4 sm:p-5 neu-accent-top">
          <div className="font-display text-2xl sm:text-3xl text-navy">{loading ? "—" : learnerCount}</div>
          <div className="text-xs text-ink/50 mt-1">Learners</div>
        </div>
        <div className="neu-card p-4 sm:p-5 flex flex-col justify-center items-start">
          <span className={`neu-badge ${openExamsCount > 0 ? "neu-badge-open" : "neu-badge-closed"}`}>
            {openExamsCount > 0 ? "Open" : "Closed"}
          </span>
          <div className="text-xs text-ink/50 mt-2">Exams status ({openExamsCount} open)</div>
        </div>
      </div>

      <div className="neu-card p-4 sm:p-5 neu-accent-top">
        <h2 className="text-sm font-medium neu-panel-title mb-3">Classes yet to submit results</h2>
        <select value={selectedExamId} onChange={(e) => setSelectedExamId(e.target.value)} className="neu-input mb-4">
          <option value="">Select exam</option>
          {exams.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
        <ClassSubmissionList examId={selectedExamId} classes={classes} examClasses={examClasses} />
      </div>
    </div>
  );
}

function ClassSubmissionList({
  examId,
  classes,
  examClasses,
}: {
  examId: string;
  classes: SchoolClass[];
  examClasses: { exam_id: string; class_id: string }[];
}) {
  const [pending, setPending] = useState<SchoolClass[]>([]);
  const [submitted, setSubmitted] = useState<SchoolClass[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (examId) check();
    else {
      setPending([]);
      setSubmitted([]);
    }
  }, [examId]);

  async function check() {
    if (!supabase) return;
    setLoading(true);
    const classIds = examClasses.filter((x) => x.exam_id === examId).map((x) => x.class_id);
    const sittingClasses = classIds.map((id) => classes.find((c) => c.id === id)).filter((c): c is SchoolClass => !!c);

    const [learnersQ, marksQ] = await Promise.all([
      supabase.from("learners").select("id, class_id").in("class_id", classIds.length ? classIds : ["00000000-0000-0000-0000-000000000000"]),
      supabase.from("marks").select("learner_id").eq("exam_id", examId),
    ]);
    const learnerClassMap = new Map((learnersQ.data || []).map((l: any) => [l.id, l.class_id]));
    const classesWithMarks = new Set((marksQ.data || []).map((m: any) => learnerClassMap.get(m.learner_id)).filter(Boolean));

    setPending(sittingClasses.filter((c) => !classesWithMarks.has(c.id)));
    setSubmitted(sittingClasses.filter((c) => classesWithMarks.has(c.id)));
    setLoading(false);
  }

  if (!examId) return <div className="text-sm text-ink/50">Select an exam above.</div>;
  if (loading) return <div className="text-sm text-ink/50">Checking…</div>;
  if (pending.length === 0 && submitted.length === 0) return <div className="text-sm text-ink/50">No classes assigned to this exam yet.</div>;

  return (
    <div className="flex flex-wrap gap-2">
      {pending.map((c) => (
        <span key={c.id} className="neu-badge neu-badge-closed">
          {c.name} — pending
        </span>
      ))}
      {submitted.map((c) => (
        <span key={c.id} className="neu-badge neu-badge-open">
          {c.name} — submitted
        </span>
      ))}
    </div>
  );
}

// ============================================================
// TEACHER DASHBOARD
// ============================================================
function TeacherDashboard() {
  const { user } = useAuth();
  const [exams, setExams] = useState<Exam[]>([]);
  const [assignments, setAssignments] = useState<TeacherAssignment[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [marksEntered, setMarksEntered] = useState(0);
  const [totalExpected, setTotalExpected] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    if (!supabase || !user) return;
    setLoading(true);
    const [ex, as, cl, su] = await Promise.all([
      supabase.from("exams").select("*").order("created_at", { ascending: false }),
      supabase.from("teacher_assignments").select("*").eq("teacher_id", user.id),
      supabase.from("classes").select("*"),
      supabase.from("subjects").select("*"),
    ]);
    const examList = ex.data || [];
    const assignmentList = as.data || [];
    setExams(examList);
    setAssignments(assignmentList);
    setClasses(cl.data || []);
    setSubjects(su.data || []);

    // Count marks entered vs expected for open exams
    const openExamIds = examList.filter((e) => !e.locked).map((e) => e.id);
    if (openExamIds.length && assignmentList.length) {
      const classIds = assignmentList.map((a) => a.class_id);
      const subjectIds = assignmentList.map((a) => a.subject_id);
      const [learnersQ, marksQ] = await Promise.all([
        supabase.from("learners").select("id, class_id").in("class_id", classIds),
        supabase.from("marks").select("learner_id, exam_id, subject_id").in("exam_id", openExamIds),
      ]);
      const learners = learnersQ.data || [];
      const marks = marksQ.data || [];

      let expected = 0;
      for (const examId of openExamIds) {
        for (const a of assignmentList) {
          const count = learners.filter((l) => l.class_id === a.class_id).length;
          expected += count;
        }
      }
      setTotalExpected(expected);

      let entered = 0;
      for (const m of marks) {
        const learner = learners.find((l) => l.id === m.learner_id);
        if (learner && assignmentList.some((a) => a.class_id === learner.class_id && a.subject_id === m.subject_id)) {
          entered++;
        }
      }
      setMarksEntered(entered);
    }
    setLoading(false);
  }

  const openExams = exams.filter((e) => !e.locked);

  return (
    <div>
      <section className="mb-6 sm:mb-8">
        <p className="neu-eyebrow">Good day</p>
        <h1 className="font-display text-2xl sm:text-3xl text-ink mt-1">{user?.name}.</h1>
        <p className="text-sm text-ink/60 mt-1">View your assignments and enter marks for ongoing exams.</p>
      </section>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-6">
        <div className="neu-card p-4 sm:p-5 neu-accent-top">
          <div className="font-display text-2xl sm:text-3xl text-navy">{loading ? "—" : assignments.length}</div>
          <div className="text-xs text-ink/50 mt-1">Your assignments</div>
        </div>
        <div className="neu-card p-4 sm:p-5 neu-accent-top">
          <div className="font-display text-2xl sm:text-3xl text-navy">{loading ? "—" : openExams.length}</div>
          <div className="text-xs text-ink/50 mt-1">Open exams</div>
        </div>
        <div className="neu-card p-4 sm:p-5 flex flex-col justify-center items-start">
          <span className={`neu-badge ${marksEntered < totalExpected ? "neu-badge-closed" : "neu-badge-open"}`}>
            {marksEntered < totalExpected ? "In Progress" : "All Done"}
          </span>
          <div className="text-xs text-ink/50 mt-2">
            {loading ? "—" : `${marksEntered} / ${totalExpected} marks entered`}
          </div>
        </div>
      </div>

      <div className="neu-card p-4 sm:p-5 neu-accent-top">
        <h2 className="text-sm font-medium neu-panel-title mb-3">Your assignments</h2>
        {loading ? (
          <div className="text-sm text-ink/50">Loading…</div>
        ) : assignments.length === 0 ? (
          <div className="text-sm text-ink/50">No assignments yet. Contact your admin.</div>
        ) : (
          <ul className="divide-y divide-navy/10">
            {assignments.map((a) => {
              const cls = classes.find((c) => c.id === a.class_id);
              const subj = subjects.find((s) => s.id === a.subject_id);
              return (
                <li key={a.id} className="py-2 flex items-center justify-between">
                  <div className="text-sm text-ink">
                    {cls?.name || "Unknown class"} — <span className="text-ink/60">{subj?.name || "Unknown subject"}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
