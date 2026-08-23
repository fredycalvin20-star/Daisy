import { useState, ReactNode } from "react";
import { useAuth } from "../lib/auth";

interface NavItem {
  key: string;
  label: string;
  mobileLabel?: string; // short label for the bottom tab bar
}

export default function Shell({
  view,
  setView,
  children,
}: {
  view: string;
  setView: (v: string) => void;
  children: ReactNode;
}) {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (!user) return null;

  const adminItems: NavItem[] = [
    { key: "dashboard", label: "Dashboard" },
    { key: "teachers", label: "Teachers" },
    { key: "classes", label: "Classes" },
    { key: "subjects", label: "Learning Areas" },
    { key: "learners", label: "Learners" },
    { key: "years", label: "Academic Years" },
    { key: "exams", label: "Exams" },
    { key: "results", label: "Marklist", mobileLabel: "Marklist" },
    { key: "overall", label: "Overall Marklist", mobileLabel: "Overall" },
  ];

  // The 4 items every admin needs one tap away on a phone. Kept short —
  // this bar has to fit 4 labels across a ~360px screen.
  const adminBottomNav: NavItem[] = [
    { key: "dashboard", label: "Dashboard" },
    { key: "results", label: "Marklist" },
    { key: "overall", label: "Overall" },
    { key: "teachers", label: "Teachers" },
  ];

  const teacherItems: NavItem[] = [
    { key: "dashboard", label: "Dashboard" },
    { key: "marks", label: "Enter Marks" },
    { key: "results", label: "Marklist" },
    { key: "myclass", label: "My Class — Learners" },
  ];

  // Most teachers here are on a phone (see README) -- "Enter Marks" is
  // the single most common action, so it goes first, not Dashboard.
  const teacherBottomNav: NavItem[] = [
    { key: "marks", label: "Enter Marks" },
    { key: "results", label: "Marklist" },
    { key: "myclass", label: "My Class" },
    { key: "dashboard", label: "Dashboard" },
  ];

  const items = user.role === "admin" ? adminItems : teacherItems;
  const bottomNav = user.role === "admin" ? adminBottomNav : teacherBottomNav;

  function handleNav(key: string) {
    setView(key);
    setMobileOpen(false);
  }

  return (
    <div className="min-h-screen font-body flex">
      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar (desktop persistent, mobile slide-over) */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 w-64 shrink-0 bg-white/70 backdrop-blur-xl text-ink flex flex-col border-r border-line transition-transform duration-200 lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="p-4 lg:p-5 border-b border-line flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div
              className="h-8 w-8 rounded border border-maroon text-maroon flex items-center justify-center font-display text-sm"
              style={{ boxShadow: "0 0 14px rgba(163,18,63,0.2)" }}
            >
              K
            </div>
            <div className="leading-tight font-body">
              <div className="text-sm text-ink">KARIOBANGI SOUTH</div>
              <div className="text-[10px] tracking-[0.2em] text-ink/40 uppercase">Exam Portal</div>
            </div>
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden text-ink/50 hover:text-ink text-xl leading-none"
            aria-label="Close menu"
          >
            ×
          </button>
        </div>

        <div className="px-4 lg:px-5 py-3 lg:py-4 border-b border-line flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-maroon/10 border border-maroon/30 flex items-center justify-center text-sm text-maroon font-body shrink-0">
            {user.name[0]}
          </div>
          <div className="leading-tight font-body min-w-0">
            <div className="text-sm text-ink truncate">{user.name}</div>
            <div className="text-[11px] text-ink/40 uppercase tracking-wide">{user.role}</div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 font-body overflow-y-auto">
          {items.map((it) => (
            <button
              key={it.key}
              onClick={() => handleNav(it.key)}
              className={`w-full text-left px-3 py-2.5 rounded text-xs uppercase tracking-wide transition border-l-2 ${
                view === it.key
                  ? "bg-maroon/10 text-maroon border-l-maroon"
                  : "border-l-transparent text-ink/50 hover:text-ink hover:bg-maroon/5"
              }`}
            >
              {it.label}
            </button>
          ))}
        </nav>

        <div className="p-3 border-t border-line">
          <button
            onClick={logout}
            className="w-full text-left px-3 py-2 rounded text-xs uppercase tracking-wide text-ink/50 hover:text-ink hover:bg-maroon/5 font-body"
          >
            Sign out
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 w-full pb-24 lg:pb-8">
        {/* Mobile header */}
        <div className="lg:hidden flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded border border-maroon text-maroon flex items-center justify-center font-display text-xs">
              K
            </div>
            <span className="text-sm font-medium text-ink">Kariobangi South</span>
          </div>
          <button
            onClick={() => setMobileOpen(true)}
            className="glass-btn-sm"
            aria-label="More menu"
          >
            More
          </button>
        </div>
        {children}
      </main>

      {/* Mobile bottom tab bar -- primary nav on phones, since most
          teachers here use one (see README "Mobile-first design"). */}
      <nav className="bottom-nav lg:hidden">
        {bottomNav.map((it) => (
          <button
            key={it.key}
            onClick={() => handleNav(it.key)}
            className={`bottom-nav-item ${view === it.key ? "bottom-nav-item-active" : ""}`}
          >
            {it.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
