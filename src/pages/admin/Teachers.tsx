import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { Teacher, SchoolClass, Subject, TeacherAssignment } from "../../types";

async function callEdgeFunction(name: string, body: unknown): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: "Supabase is not configured." };
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) return { ok: false, error: "Your session expired. Please log in again." };
  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${name}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  const result = await res.json();
  if (!res.ok) return { ok: false, error: result.error || "Something went wrong." };
  return { ok: true };
}

export default function TeachersPage() {
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [assignments, setAssignments] = useState<TeacherAssignment[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [resetId, setResetId] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetSaving, setResetSaving] = useState(false);
  const [resetError, setResetError] = useState("");
  const [resetStatus, setResetStatus] = useState("");

  const [form, setForm] = useState({
    name: "",
    phone_number: "",
    password: "",
    tsc_number: "",
    role: "teacher" as "admin" | "teacher",
  });
  const [editingId, setEditingId] = useState<string | null>(null);

  async function loadAll() {
    if (!supabase) return;
    setLoading(true);
    const [t, c, s, a] = await Promise.all([
      supabase.from("teachers").select("*").order("name"),
      supabase.from("classes").select("*").order("name"),
      supabase.from("subjects").select("*").order("name"),
      supabase.from("teacher_assignments").select("*"),
    ]);
    if (t.error) setError(t.error.message);
    setTeachers(t.data || []);
    setClasses(c.data || []);
    setSubjects(s.data || []);
    setAssignments(a.data || []);
    setLoading(false);
  }

  useEffect(() => {
    loadAll();
  }, []);

  function resetForm() {
    setForm({ name: "", phone_number: "", password: "", tsc_number: "", role: "teacher" });
    setEditingId(null);
  }

  async function save() {
    if (!supabase) return;
    setError("");

    if (editingId) {
      const { error: err } = await supabase
        .from("teachers")
        .update({ name: form.name, role: form.role })
        .eq("id", editingId);
      if (err) return setError(err.message);
      resetForm();
      loadAll();
      return;
    }

    if (!form.name.trim() || !form.phone_number.trim() || !form.password) {
      setError("Name, phone number and password are all required.");
      return;
    }
    if (form.password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    setSaving(true);
    const result = await callEdgeFunction("create-teacher", {
      name: form.name,
      phone_number: form.phone_number,
      password: form.password,
      tsc_number: form.tsc_number || null,
      role: form.role,
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.error!);
      return;
    }
    resetForm();
    loadAll();
  }

  async function remove(id: string) {
    if (!supabase) return;
    if (
      !confirm(
        "Delete this teacher's profile? Their assignments will be removed and they'll lose access to the portal immediately."
      )
    )
      return;
    const { error: err } = await supabase.from("teachers").delete().eq("id", id);
    if (err) setError(err.message);
    else loadAll();
  }

  async function submitReset(teacherId: string) {
    if (resetPassword.length < 6) {
      setResetError("Password must be at least 6 characters.");
      return;
    }
    setResetSaving(true);
    setResetError("");
    const result = await callEdgeFunction("reset-teacher-password", { teacher_id: teacherId, password: resetPassword });
    setResetSaving(false);
    if (!result.ok) {
      setResetError(result.error!);
      return;
    }
    setResetStatus("Password reset. Share the new password with this teacher directly.");
    setResetPassword("");
  }

  async function toggleAssignment(teacherId: string, classId: string, subjectId: string) {
    if (!supabase) return;
    const existing = assignments.find(
      (a) => a.teacher_id === teacherId && a.class_id === classId && a.subject_id === subjectId
    );
    if (existing) {
      await supabase.from("teacher_assignments").delete().eq("id", existing.id);
    } else {
      await supabase.from("teacher_assignments").insert({ teacher_id: teacherId, class_id: classId, subject_id: subjectId });
    }
    loadAll();
  }

  return (
    <div>
      <header className="mb-6">
        <h1 className="font-display text-2xl text-ink">Teachers</h1>
        <p className="text-sm text-ink/60 mt-1">Manage staff accounts and assign classes and subjects.</p>
      </header>

      <div className="glass-card p-5 mb-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            placeholder="Full name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="glass-input"
          />
          <input
            placeholder="Phone number"
            value={form.phone_number}
            onChange={(e) => setForm({ ...form, phone_number: e.target.value })}
            disabled={!!editingId}
            className="glass-input disabled:opacity-50"
          />
          {!editingId && (
            <input
              placeholder="Password (min 6 characters)"
              type="text"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="glass-input"
            />
          )}
          <select
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value as "admin" | "teacher" })}
            className="glass-input"
          >
            <option value="teacher">Teacher</option>
            <option value="admin">Admin</option>
          </select>
          {!editingId && (
            <input
              placeholder="TSC number (optional, for records)"
              value={form.tsc_number}
              onChange={(e) => setForm({ ...form, tsc_number: e.target.value })}
              className="glass-input"
            />
          )}
        </div>
        {editingId && (
          <p className="text-xs text-ink/40 mt-2">
            Phone number can't be changed here — it's tied to a real login account. Use "Reset password" below if
            they've forgotten it, or delete and re-add them if the phone number itself needs to change.
          </p>
        )}
        {!editingId && (
          <p className="text-xs text-ink/40 mt-2">
            Teachers can't change their own password — set it here and share it with them directly. You can reset it
            later from their entry below if they forget it.
          </p>
        )}
        <div className="flex gap-2 mt-3">
          <button onClick={save} disabled={saving} className="glass-btn disabled:opacity-50">
            {saving ? "Saving…" : editingId ? "Save changes" : "Add teacher"}
          </button>
          {editingId && (
            <button onClick={resetForm} className="text-sm text-ink/50 px-2">
              Cancel
            </button>
          )}
        </div>
        {error && <div className="text-sm text-maroon mt-2">{error}</div>}
      </div>

      <div className="glass-card overflow-hidden">
        {loading ? (
          <div className="p-6 text-sm text-ink/50">Loading…</div>
        ) : teachers.length === 0 ? (
          <div className="p-6 text-sm text-ink/50">No teachers yet.</div>
        ) : (
          <ul className="divide-y divide-line">
            {teachers.map((t) => {
              const teacherAssignments = assignments.filter((a) => a.teacher_id === t.id);
              return (
                <li key={t.id} className="px-4 sm:px-5 py-3">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm text-ink font-medium truncate">
                        {t.name} <span className="text-xs text-ink/40 capitalize">· {t.role}</span>
                      </div>
                      <div className="text-xs text-ink/50">
                        Phone {t.phone_number}
                        {t.tsc_number ? ` · TSC ${t.tsc_number}` : ""} · {teacherAssignments.length} assignment(s)
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 sm:gap-3 shrink-0">
                      <button
                        onClick={() => setOpenId(openId === t.id ? null : t.id)}
                        className="text-xs text-maroon font-medium"
                      >
                        {openId === t.id ? "Hide assignments" : "Assign classes"}
                      </button>
                      <button
                        onClick={() => {
                          setResetId(resetId === t.id ? null : t.id);
                          setResetPassword("");
                          setResetError("");
                          setResetStatus("");
                        }}
                        className="text-xs text-ink/50 hover:text-ink"
                      >
                        {resetId === t.id ? "Cancel reset" : "Reset password"}
                      </button>
                      <button
                        onClick={() => {
                          setEditingId(t.id);
                          setForm({
                            name: t.name,
                            phone_number: t.phone_number,
                            password: "",
                            tsc_number: t.tsc_number ?? "",
                            role: t.role,
                          });
                        }}
                        className="text-xs text-ink/50 hover:text-ink"
                      >
                        Edit
                      </button>
                      <button onClick={() => remove(t.id)} className="text-xs text-maroon hover:opacity-70">
                        Delete
                      </button>
                    </div>
                  </div>

                  {resetId === t.id && (
                    <div className="mt-3 pt-3 border-t border-line flex items-center gap-2 flex-wrap">
                      <input
                        placeholder="New password (min 6 characters)"
                        value={resetPassword}
                        onChange={(e) => setResetPassword(e.target.value)}
                        className="glass-input w-56"
                      />
                      <button
                        onClick={() => submitReset(t.id)}
                        disabled={resetSaving}
                        className="glass-btn-sm disabled:opacity-40"
                      >
                        {resetSaving ? "Saving…" : "Set new password"}
                      </button>
                      {resetStatus && <span className="text-xs text-maroon">{resetStatus}</span>}
                      {resetError && <span className="text-xs text-maroon">{resetError}</span>}
                    </div>
                  )}

                  {openId === t.id && (
                    <div className="mt-3 pt-3 border-t border-line">
                      <p className="text-xs text-ink/40 mb-2">Click a class + subject to toggle assignment.</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-64 overflow-y-auto pr-1">
                        {classes.map((cls) => (
                          <div key={cls.id} className="glass-card p-3">
                            <div className="text-xs font-medium text-ink mb-2">{cls.name}</div>
                            <div className="flex flex-wrap gap-1.5">
                              {subjects.map((subj) => {
                                const isAssigned = assignments.some(
                                  (a) => a.teacher_id === t.id && a.class_id === cls.id && a.subject_id === subj.id
                                );
                                return (
                                  <button
                                    key={subj.id}
                                    onClick={() => toggleAssignment(t.id, cls.id, subj.id)}
                                    className={`text-[11px] px-2 py-1 rounded border transition ${
                                      isAssigned
                                        ? "bg-maroon/20 border-maroon/40 text-maroon"
                                        : "bg-black/5 border-black/10 text-ink/50 hover:text-ink hover:bg-black/10"
                                    }`}
                                  >
                                    {subj.name}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
