import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { SchoolClass, Teacher } from "../../types";

export default function ClassesPage() {
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [newName, setNewName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    if (!supabase) return;
    setLoading(true);
    const [c, t] = await Promise.all([
      supabase.from("classes").select("*").order("name"),
      supabase.from("teachers").select("*"),
    ]);
    if (c.error) setError(c.error.message);
    setClasses(c.data || []);
    setTeachers(t.data || []);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function add() {
    if (!supabase || !newName.trim()) return;
    setError("");
    const { error: err } = await supabase.from("classes").insert({ name: newName.trim() });
    if (err) setError(err.message);
    else {
      setNewName("");
      load();
    }
  }

  async function setClassTeacher(classId: string, teacherId: string) {
    if (!supabase) return;
    setError("");
    const { error: err } = await supabase
      .from("classes")
      .update({ class_teacher_id: teacherId || null })
      .eq("id", classId);
    if (err) setError(err.message);
    else load();
  }

  async function remove(id: string) {
    if (!supabase) return;
    if (!confirm("Delete this class? Learners in it will need to be reassigned first.")) return;
    const { error: err } = await supabase.from("classes").delete().eq("id", id);
    if (err) setError(err.message);
    else load();
  }

  return (
    <div>
      <header className="mb-6">
        <h1 className="font-display text-2xl text-ink">Classes</h1>
        <p className="text-sm text-ink/60 mt-1">Manage classes and assign a class teacher to each.</p>
      </header>

      <div className="neu-card p-5 mb-5">
        <div className="flex gap-2">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && add()}
            placeholder="New class, e.g. 9A5"
            className="flex-1 neu-input"
          />
          <button onClick={add} className="neu-btn">
            Add
          </button>
        </div>
        {error && <div className="text-sm text-maroon mt-2">{error}</div>}
      </div>

      <div className="neu-card overflow-hidden">
        {loading ? (
          <div className="p-6 text-sm text-ink/50">Loading…</div>
        ) : classes.length === 0 ? (
          <div className="p-6 text-sm text-ink/50">No classes yet.</div>
        ) : (
          <ul className="divide-y divide-navy/10">
            {classes.map((c) => (
              <li key={c.id} className="flex items-center justify-between px-5 py-3 gap-3">
                <span className="text-sm text-ink font-medium w-16 shrink-0">{c.name}</span>
                <select
                  value={c.class_teacher_id || ""}
                  onChange={(e) => setClassTeacher(c.id, e.target.value)}
                  className="neu-input flex-1 text-sm"
                >
                  <option value="">No class teacher assigned</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <button onClick={() => remove(c.id)} className="text-xs text-maroon hover:opacity-70 shrink-0">
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
