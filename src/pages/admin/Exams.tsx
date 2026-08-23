import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { Exam, AcademicYear, SchoolClass } from "../../types";

export default function ExamsPage() {
  const [exams, setExams] = useState<Exam[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [examClasses, setExamClasses] = useState<{ exam_id: string; class_id: string }[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);

  const [form, setForm] = useState({ name: "", term: 1, academic_year_id: "" });

  async function loadAll() {
    if (!supabase) return;
    setLoading(true);
    const [e, y, c, ec] = await Promise.all([
      supabase.from("exams").select("*").order("created_at", { ascending: false }),
      supabase.from("academic_years").select("*").order("year", { ascending: false }),
      supabase.from("classes").select("*").order("name"),
      supabase.from("exam_classes").select("*"),
    ]);
    if (e.error) setError(e.error.message);
    setExams(e.data || []);
    setYears(y.data || []);
    setClasses(c.data || []);
    setExamClasses(ec.data || []);
    if (!form.academic_year_id && y.data && y.data.length) setForm((f) => ({ ...f, academic_year_id: y.data![0].id }));
    setLoading(false);
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function createExam() {
    if (!supabase) return;
    setError("");
    if (!form.name.trim() || !form.academic_year_id) {
      setError("Exam name and academic year are required.");
      return;
    }
    const { error: err } = await supabase.from("exams").insert(form);
    if (err) return setError(err.message);
    setForm({ ...form, name: "" });
    loadAll();
  }

  async function toggleLock(exam: Exam) {
    if (!supabase) return;
    const { error: err } = await supabase.from("exams").update({ locked: !exam.locked }).eq("id", exam.id);
    if (err) setError(err.message);
    else loadAll();
  }

  async function remove(id: string) {
    if (!supabase) return;
    if (!confirm("Delete this exam? All marks recorded for it will also be deleted.")) return;
    const { error: err } = await supabase.from("exams").delete().eq("id", id);
    if (err) setError(err.message);
    else loadAll();
  }

  async function toggleClass(examId: string, classId: string) {
    if (!supabase) return;
    const existing = examClasses.find((x) => x.exam_id === examId && x.class_id === classId);
    if (existing) {
      await supabase.from("exam_classes").delete().eq("exam_id", examId).eq("class_id", classId);
    } else {
      await supabase.from("exam_classes").insert({ exam_id: examId, class_id: classId });
    }
    loadAll();
  }

  const yearLabel = (id: string) => years.find((y) => y.id === id)?.year ?? "—";

  return (
    <div>
      <header className="mb-6">
        <h1 className="font-display text-2xl text-ink">Exams</h1>
        <p className="text-sm text-ink/60 mt-1">Create exams, assign which classes sit them, and lock once marks are final.</p>
      </header>

      {years.length === 0 && (
        <div className="text-sm text-maroon bg-maroon/10 border border-maroon/20 rounded-lg px-3 py-2 mb-4">
          Add an academic year first (Academic Years page) before creating an exam.
        </div>
      )}

      <div className="neu-card p-5 mb-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            placeholder="Exam name, e.g. Mid Term"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="neu-input"
          />
          <select
            value={form.term}
            onChange={(e) => setForm({ ...form, term: Number(e.target.value) })}
            className="neu-input"
          >
            <option value={1}>Term 1</option>
            <option value={2}>Term 2</option>
            <option value={3}>Term 3</option>
          </select>
          <select
            value={form.academic_year_id}
            onChange={(e) => setForm({ ...form, academic_year_id: e.target.value })}
            className="neu-input"
          >
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                {y.year}
              </option>
            ))}
          </select>
        </div>
        <button
          onClick={createExam}
          disabled={years.length === 0}
          className="mt-3 neu-btn disabled:opacity-40"
        >
          Create exam
        </button>
        {error && <div className="text-sm text-maroon mt-2">{error}</div>}
      </div>

      <div className="neu-card overflow-hidden">
        {loading ? (
          <div className="p-6 text-sm text-ink/50">Loading…</div>
        ) : exams.length === 0 ? (
          <div className="p-6 text-sm text-ink/50">No exams yet.</div>
        ) : (
          <ul className="divide-y divide-line">
            {exams.map((ex) => (
              <li key={ex.id} className="px-5 py-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm text-ink font-medium">
                      {ex.name}{" "}
                      {ex.locked && (
                        <span className="text-[10px] uppercase tracking-wide bg-maroon/10 text-maroon px-2 py-0.5 rounded-full ml-1">
                          Locked
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-ink/50">
                      Term {ex.term} · {yearLabel(ex.academic_year_id)} ·{" "}
                      {examClasses.filter((x) => x.exam_id === ex.id).length} class(es) sitting
                    </div>
                  </div>
                  <div className="flex gap-3 shrink-0">
                    <button onClick={() => setOpenId(openId === ex.id ? null : ex.id)} className="text-xs text-navy font-medium">
                      {openId === ex.id ? "Hide classes" : "Assign classes"}
                    </button>
                    <button onClick={() => toggleLock(ex)} className="text-xs text-ink/50 hover:text-ink">
                      {ex.locked ? "Unlock" : "Lock"}
                    </button>
                    <button onClick={() => remove(ex.id)} className="text-xs text-maroon hover:opacity-70">
                      Delete
                    </button>
                  </div>
                </div>
                {openId === ex.id && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {classes.map((c) => {
                      const checked = examClasses.some((x) => x.exam_id === ex.id && x.class_id === c.id);
                      return (
                        <label
                          key={c.id}
                          className={`text-xs px-3 py-1.5 rounded-full border cursor-pointer ${
                            checked ? "bg-navy text-ink border-navy" : "border-navy/10 text-ink/60"
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="hidden"
                            checked={checked}
                            onChange={() => toggleClass(ex.id, c.id)}
                          />
                          {c.name}
                        </label>
                      );
                    })}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
