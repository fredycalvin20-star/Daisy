import { useEffect, useMemo, useState } from "react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { Exam, Learner, SchoolClass, Subject, TeacherAssignment, Mark, ExamSubjectConfig, cbcLevel } from "../../types";

export default function MarkEntry() {
  const { user } = useAuth();
  const [assignments, setAssignments] = useState<TeacherAssignment[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [examClasses, setExamClasses] = useState<{ exam_id: string; class_id: string }[]>([]);
  const [learners, setLearners] = useState<Learner[]>([]);
  const [marks, setMarks] = useState<Record<string, Mark>>({}); // key = learnerId
  const [scores, setScores] = useState<Record<string, string>>({}); // draft values, key = learnerId

  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [examId, setExamId] = useState("");
  const [maxMarks, setMaxMarks] = useState<ExamSubjectConfig | null>(null);
  const [maxMarksDraft, setMaxMarksDraft] = useState("100");
  const [savingMax, setSavingMax] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadContext();
  }, []);

  async function loadContext() {
    if (!supabase || !user) return;
    setLoading(true);
    const [a, c, s, e, ec] = await Promise.all([
      supabase.from("teacher_assignments").select("*").eq("teacher_id", user.id),
      supabase.from("classes").select("*").order("name"),
      supabase.from("subjects").select("*").order("name"),
      supabase.from("exams").select("*").order("created_at", { ascending: false }),
      supabase.from("exam_classes").select("*"),
    ]);
    setAssignments(a.data || []);
    setClasses(c.data || []);
    setSubjects(s.data || []);
    setExams(e.data || []);
    setExamClasses(ec.data || []);
    setLoading(false);
  }

  const myClasses = useMemo(() => {
    const ids = new Set(assignments.map((a) => a.class_id));
    return classes.filter((c) => ids.has(c.id));
  }, [assignments, classes]);

  // A teacher given English or Kiswahili automatically also holds
  // Composition or Insha (see the pair_learning_area_assignment trigger
  // in schema.sql) — but each pair should still show as ONE learning
  // area to pick from here, not two, so mark entry stays simple.
  const mySubjectsForClass = useMemo(() => {
    const ids = new Set(assignments.filter((a) => a.class_id === classId).map((a) => a.subject_id));
    const assigned = subjects.filter((s) => ids.has(s.id));
    const hidden = new Set(["Composition", "Insha"]);
    return assigned.filter((s) => !hidden.has(s.name));
  }, [assignments, subjects, classId]);

  const examsForClass = useMemo(() => {
    const ids = new Set(examClasses.filter((x) => x.class_id === classId).map((x) => x.exam_id));
    return exams.filter((e) => ids.has(e.id));
  }, [examClasses, exams, classId]);

  const currentExam = exams.find((e) => e.id === examId);
  const currentSubject = subjects.find((s) => s.id === subjectId);
  const isPairedSubject = currentSubject?.name === "English" || currentSubject?.name === "Kiswahili";
  const partnerName = currentSubject?.name === "English" ? "Composition" : currentSubject?.name === "Kiswahili" ? "Insha" : null;

  useEffect(() => {
    if (classId && !mySubjectsForClass.some((s) => s.id === subjectId)) setSubjectId("");
    if (classId && !examsForClass.some((e) => e.id === examId)) setExamId("");
  }, [classId]);

  useEffect(() => {
    if (classId && subjectId && examId) loadGrid();
  }, [classId, subjectId, examId]);

  async function loadGrid() {
    if (!supabase) return;
    setError("");
    setStatus("");
    const [l, m, cfg] = await Promise.all([
      supabase.from("learners").select("*").eq("class_id", classId).order("name"),
      supabase.from("marks").select("*").eq("exam_id", examId).eq("subject_id", subjectId),
      supabase.from("exam_subject_config").select("*").eq("exam_id", examId).eq("subject_id", subjectId).maybeSingle(),
    ]);
    setLearners(l.data || []);
    const markMap: Record<string, Mark> = {};
    const scoreMap: Record<string, string> = {};
    (m.data || []).forEach((mk: any) => {
      markMap[mk.learner_id] = mk;
      scoreMap[mk.learner_id] = String(mk.score);
    });
    setMarks(markMap);
    setScores(scoreMap);
    setMaxMarks(cfg.data || null);
    setMaxMarksDraft(cfg.data ? String(cfg.data.max_marks) : "100");
  }

  async function saveMaxMarks() {
    if (!supabase || !user || !examId || !subjectId) return;
    const val = Number(maxMarksDraft);
    if (Number.isNaN(val) || val <= 0) {
      setError("Max marks must be a positive number.");
      return;
    }
    setSavingMax(true);
    setError("");
    const { data, error: err } = await supabase
      .from("exam_subject_config")
      .upsert(
        { exam_id: examId, subject_id: subjectId, max_marks: val, set_by: user.id, updated_at: new Date().toISOString() },
        { onConflict: "exam_id,subject_id" }
      )
      .select()
      .single();
    setSavingMax(false);
    if (err) {
      setError(err.message);
      return;
    }
    setMaxMarks(data as ExamSubjectConfig);
    setStatus("Max marks saved. Scores are now graded as a percentage of this.");
  }

  function updateScore(learnerId: string, value: string) {
    setScores((s) => ({ ...s, [learnerId]: value }));
  }

  const effectiveMax = maxMarks?.max_marks ?? Number(maxMarksDraft) ?? 100;

  async function saveAll() {
    if (!supabase || !currentExam) return;
    if (currentExam.locked) {
      setError("This exam is locked by admin. You can no longer edit marks for it.");
      return;
    }
    if (!maxMarks) {
      setError("Set and save the max marks for this subject before entering scores.");
      return;
    }
    setError("");
    setSaving(true);
    const rows = learners
      .map((l) => {
        const raw = scores[l.id];
        if (raw === undefined || raw === "") return null;
        const score = Number(raw);
        if (Number.isNaN(score) || score < 0 || score > effectiveMax) return { invalid: true, name: l.name };
        return {
          exam_id: examId,
          learner_id: l.id,
          subject_id: subjectId,
          score,
          entered_by: user!.id,
          updated_at: new Date().toISOString(),
        };
      })
      .filter(Boolean) as any[];

    const invalid = rows.find((r) => r.invalid);
    if (invalid) {
      setSaving(false);
      setError(`Invalid score for ${invalid.name}. Scores must be between 0 and ${effectiveMax}.`);
      return;
    }

    const { error: err } = await supabase.from("marks").upsert(rows, { onConflict: "exam_id,learner_id,subject_id" });
    setSaving(false);
    if (err) {
      setError(err.message);
      return;
    }
    setStatus(`Saved ${rows.length} mark(s).`);
    loadGrid();
  }

  return (
    <div>
      <header className="mb-6">
        <h1 className="font-display text-2xl text-ink">Enter Marks</h1>
        <p className="text-sm text-ink/60 mt-1">Pick a class, learning area and exam you're assigned to, then fill in the grid.</p>
      </header>

      {!loading && myClasses.length === 0 && (
        <div className="text-sm text-ink/60 glass-card p-6">
          You haven't been assigned to any classes yet. Ask your admin to assign you a class and subject.
        </div>
      )}

      {myClasses.length > 0 && (
        <>
          <div className="glass-card p-5 mb-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select value={classId} onChange={(e) => setClassId(e.target.value)} className="glass-input">
              <option value="">Select class</option>
              {myClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              disabled={!classId}
              className="glass-input disabled:opacity-50"
            >
              <option value="">Select learning area</option>
              {mySubjectsForClass.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={examId}
              onChange={(e) => setExamId(e.target.value)}
              disabled={!classId}
              className="glass-input disabled:opacity-50"
            >
              <option value="">Select exam</option>
              {examsForClass.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} (Term {e.term})
                </option>
              ))}
            </select>
          </div>

          {isPairedSubject && classId && (
            <div className="text-xs text-ink/50 mb-4 px-1">
              {currentSubject?.name} covers <strong>{partnerName}</strong> too — you're assigned both automatically.
            </div>
          )}

          {currentExam?.locked && (
            <div className="text-sm text-maroon bg-maroon/10 border border-maroon/20 rounded-lg px-3 py-2 mb-4">
              This exam is locked. You can view marks but can't edit them — ask admin to unlock it.
            </div>
          )}

          {classId && subjectId && examId && (
            <>
              <div className="glass-card p-5 mb-5">
                <div className="text-sm font-medium text-ink mb-2">Max marks for {currentSubject?.name}</div>
                <p className="text-xs text-ink/50 mb-3">
                  What was this exam out of? Set it once — every score below is graded as a percentage of this, not out of 100.
                </p>
                <div className="flex items-center gap-3 flex-wrap">
                  <input
                    type="number"
                    min={1}
                    value={maxMarksDraft}
                    onChange={(e) => setMaxMarksDraft(e.target.value)}
                    disabled={!!currentExam?.locked}
                    className="glass-input w-28 disabled:opacity-50"
                  />
                  <button onClick={saveMaxMarks} disabled={savingMax || !!currentExam?.locked} className="glass-btn-sm disabled:opacity-40">
                    {savingMax ? "Saving…" : maxMarks ? "Update" : "Save"}
                  </button>
                  {maxMarks && <span className="text-xs text-ink/50">Currently out of {maxMarks.max_marks}.</span>}
                  {!maxMarks && <span className="text-xs text-maroon">Not set yet — set this before entering scores.</span>}
                </div>
              </div>

              <div className="glass-card overflow-hidden">
                {learners.length === 0 ? (
                  <div className="p-6 text-sm text-ink/50">No learners in this class yet.</div>
                ) : !maxMarks ? (
                  <div className="p-6 text-sm text-ink/50">Set the max marks above first.</div>
                ) : (
                  <>
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="bg-paper text-left">
                          <th className="px-5 py-3 font-medium text-ink/60">Learner</th>
                          <th className="px-5 py-3 font-medium text-ink/60 w-32">Score (0–{maxMarks.max_marks})</th>
                          <th className="px-5 py-3 font-medium text-ink/60 w-20">%</th>
                          <th className="px-5 py-3 font-medium text-ink/60 w-28">Level</th>
                        </tr>
                      </thead>
                      <tbody>
                        {learners.map((l) => {
                          const val = scores[l.id] ?? "";
                          const numeric = Number(val);
                          const valid = val !== "" && !Number.isNaN(numeric);
                          const pct = valid ? (numeric / maxMarks.max_marks) * 100 : null;
                          const level = pct !== null ? cbcLevel(pct) : null;
                          return (
                            <tr key={l.id} className="border-t border-line">
                              <td className="px-5 py-2 text-ink">{l.name}</td>
                              <td className="px-5 py-2">
                                <input
                                  type="number"
                                  min={0}
                                  max={maxMarks.max_marks}
                                  value={val}
                                  disabled={!!currentExam?.locked}
                                  onChange={(e) => updateScore(l.id, e.target.value)}
                                  className="w-24 glass-input text-sm disabled:opacity-50"
                                />
                              </td>
                              <td className="px-5 py-2 text-xs text-ink/60">{pct !== null ? `${Math.round(pct)}%` : "—"}</td>
                              <td className="px-5 py-2 text-xs text-ink/60">{level ?? "—"}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    <div className="p-5 border-t border-line flex items-center gap-3 flex-wrap">
                      <button
                        onClick={saveAll}
                        disabled={saving || !!currentExam?.locked}
                        className="glass-btn disabled:opacity-40"
                      >
                        {saving ? "Saving…" : "Save all marks"}
                      </button>
                      {status && <span className="text-sm text-maroon">{status}</span>}
                      {error && <span className="text-sm text-maroon">{error}</span>}
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
