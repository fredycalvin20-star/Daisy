import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { SchoolClass } from "../../types";
import LearnersPage from "../admin/Learners";

export default function MyClassLearners() {
  const { user } = useAuth();
  const [myClass, setMyClass] = useState<SchoolClass | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    if (!supabase || !user) return;
    setLoading(true);
    const { data } = await supabase.from("classes").select("*").eq("class_teacher_id", user.id);
    setMyClass((data && data[0]) || null);
    setLoading(false);
  }

  if (loading) return <div className="text-sm text-ink/50">Loading…</div>;

  if (!myClass) {
    return (
      <div className="neu-card p-6 text-sm text-ink/50">
        You're not assigned as a class teacher for any class yet. Ask your admin to assign you one from the
        Classes page.
      </div>
    );
  }

  return <LearnersPage restrictToClassId={myClass.id} />;
}
