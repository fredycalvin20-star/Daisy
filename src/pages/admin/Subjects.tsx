import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { Subject } from "../../types";

// Learning areas are fixed by the CBC curriculum for this grade band —
// there is deliberately no add/edit/delete here. The database itself
// only grants SELECT on this table (see supabase/schema.sql), so even
// a direct API call can't add one; this page just reflects that.
export default function SubjectsPage() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!supabase) return;
    supabase
      .from("subjects")
      .select("*")
      .order("name")
      .then(({ data }) => {
        setSubjects(data || []);
        setLoading(false);
      });
  }, []);

  return (
    <div>
      <header className="mb-6">
        <h1 className="font-display text-2xl text-ink">Learning Areas</h1>
        <p className="text-sm text-ink/60 mt-1">
          Fixed by the CBC curriculum for this grade band — they can't be added, renamed, or removed here.
        </p>
      </header>

      <div className="neu-card overflow-hidden">
        {loading ? (
          <div className="p-6 text-sm text-ink/50">Loading…</div>
        ) : (
          <ul className="divide-y divide-navy/10">
            {subjects.map((s) => (
              <li key={s.id} className="px-4 sm:px-5 py-3 text-sm text-ink">
                {s.name}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
