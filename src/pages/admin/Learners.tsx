import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { Learner, SchoolClass } from "../../types";

// If restrictToClassId is set (class teacher use), the class picker is
// hidden and every learner added/shown is locked to that one class.
export default function LearnersPage({ restrictToClassId }: { restrictToClassId?: string }) {
  const [learners, setLearners] = useState<Learner[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [filterClass, setFilterClass] = useState(restrictToClassId || "");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: "", admission_number: "", class_id: restrictToClassId || "" });
  const [editingId, setEditingId] = useState<string | null>(null);

  async function loadAll() {
    if (!supabase) return;
    setLoading(true);
    const [l, c] = await Promise.all([
      supabase.from("learners").select("*").order("name"),
      supabase.from("classes").select("*").order("name"),
    ]);
    if (l.error) setError(l.error.message);
    setLearners(l.data || []);
    setClasses(c.data || []);
    if (!form.class_id) {
      const defaultClass = restrictToClassId || c.data?.[0]?.id || "";
      setForm((f) => ({ ...f, class_id: defaultClass }));
    }
    setLoading(false);
  }

  useEffect(() => {
    loadAll();
  }, []);

  function resetForm() {
    setForm({ name: "", admission_number: "", class_id: restrictToClassId || classes[0]?.id || "" });
    setEditingId(null);
  }

  async function save() {
    if (!supabase) return;
    setError("");
    if (!form.name.trim() || !form.admission_number.trim() || !form.class_id) {
      setError("Name, admission number and class are all required.");
      return;
    }
    if (editingId) {
      const { error: err } = await supabase.from("learners").update(form).eq("id", editingId);
      if (err) return setError(err.message);
    } else {
      const { error: err } = await supabase.from("learners").insert(form);
      if (err) return setError(err.message);
    }
    resetForm();
    loadAll();
  }

  async function remove(id: string) {
    if (!supabase) return;
    if (!confirm("Delete this learner? Their marks history will also be removed.")) return;
    const { error: err } = await supabase.from("learners").delete().eq("id", id);
    if (err) setError(err.message);
    else loadAll();
  }

  const visible = restrictToClassId
    ? learners.filter((l) => l.class_id === restrictToClassId)
    : filterClass
    ? learners.filter((l) => l.class_id === filterClass)
    : learners;
  const className = (id: string) => classes.find((c) => c.id === id)?.name || "—";

  return (
    <div>
      <header className="mb-6">
        <h1 className="font-display text-2xl text-ink">
          {restrictToClassId ? `Learners — ${className(restrictToClassId)}` : "Learners"}
        </h1>
        <p className="text-sm text-ink/60 mt-1">
          {restrictToClassId ? "Add and manage learners in your class." : "Manage the learner roster."}
        </p>
      </header>

      <div className="neu-card p-5 mb-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            placeholder="Full name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="neu-input"
          />
          <input
            placeholder="Admission number"
            value={form.admission_number}
            onChange={(e) => setForm({ ...form, admission_number: e.target.value })}
            className="neu-input"
          />
          {restrictToClassId ? (
            <div className="neu-input flex items-center text-ink/60">{className(restrictToClassId)}</div>
          ) : (
            <select value={form.class_id} onChange={(e) => setForm({ ...form, class_id: e.target.value })} className="neu-input">
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="flex gap-2 mt-3">
          <button onClick={save} className="neu-btn">
            {editingId ? "Save changes" : "Add learner"}
          </button>
          {editingId && (
            <button onClick={resetForm} className="text-sm text-ink/50 px-2">
              Cancel
            </button>
          )}
        </div>
        {error && <div className="text-sm text-maroon mt-2">{error}</div>}
      </div>

      {!restrictToClassId && (
        <div className="flex items-center justify-between mb-3">
          <select value={filterClass} onChange={(e) => setFilterClass(e.target.value)} className="neu-input">
            <option value="">All classes ({learners.length})</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="neu-card overflow-hidden">
        {loading ? (
          <div className="p-6 text-sm text-ink/50">Loading…</div>
        ) : visible.length === 0 ? (
          <div className="p-6 text-sm text-ink/50">No learners here yet.</div>
        ) : (
          <ul className="divide-y divide-navy/10">
            {visible.map((l) => (
              <li key={l.id} className="flex items-center justify-between px-5 py-3">
                <div>
                  <div className="text-sm text-ink font-medium">{l.name}</div>
                  <div className="text-xs text-ink/50">
                    Adm {l.admission_number} · {className(l.class_id)}
                  </div>
                </div>
                <div className="flex gap-3 shrink-0">
                  <button
                    onClick={() => {
                      setEditingId(l.id);
                      setForm({ name: l.name, admission_number: l.admission_number, class_id: l.class_id });
                    }}
                    className="text-xs text-ink/50 hover:text-ink"
                  >
                    Edit
                  </button>
                  <button onClick={() => remove(l.id)} className="text-xs text-maroon hover:opacity-70">
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
