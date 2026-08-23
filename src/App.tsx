import { useState } from "react";
import { useAuth } from "./lib/auth";
import Login from "./pages/Login";
import Shell from "./components/Shell";
import Dashboard from "./pages/Dashboard";
import Results from "./pages/Results";
import TeachersPage from "./pages/admin/Teachers";
import ClassesPage from "./pages/admin/Classes";
import LearnersPage from "./pages/admin/Learners";
import ExamsPage from "./pages/admin/Exams";
import SubjectsPage from "./pages/admin/Subjects";
import OverallMarklist from "./pages/admin/OverallMarklist";
import SimpleCrud from "./components/SimpleCrud";
import MarkEntry from "./pages/teacher/MarkEntry";
import MyClassLearners from "./pages/teacher/MyClassLearners";

export default function App() {
  const { user, ready } = useAuth();
  const [view, setView] = useState("dashboard");

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-sm text-ink/50 font-body">Loading…</p>
      </div>
    );
  }

  if (!user) return <Login />;

  function renderView() {
    if (view === "dashboard") return <Dashboard />;
    if (view === "results") return <Results />;

    if (user!.role === "admin") {
      if (view === "teachers") return <TeachersPage />;
      if (view === "classes") return <ClassesPage />;
      if (view === "subjects") return <SubjectsPage />;
      if (view === "learners") return <LearnersPage />;
      if (view === "years")
        return (
          <SimpleCrud
            title="Academic Years"
            table="academic_years"
            fieldLabel="Year"
            fieldKey="year"
            fieldType="number"
            helperText="e.g. 2025, 2026"
          />
        );
      if (view === "exams") return <ExamsPage />;
      if (view === "overall") return <OverallMarklist />;
    }

    if (user!.role === "teacher") {
      if (view === "marks") return <MarkEntry />;
      if (view === "myclass") return <MyClassLearners />;
    }

    return <Dashboard />;
  }

  return (
    <Shell view={view} setView={setView}>
      {renderView()}
    </Shell>
  );
}
