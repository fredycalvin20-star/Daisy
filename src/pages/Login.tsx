import { useState } from "react";
import { supabase } from "../lib/supabase";
import { phoneToEmail } from "../lib/credentials";

export default function Login() {
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError("");
    if (!supabase) {
      setError("Supabase is not configured. Check your .env file.");
      return;
    }
    if (!phone.trim() || !password) {
      setError("Enter your phone number and password.");
      return;
    }
    setBusy(true);
    const { error: err } = await supabase.auth.signInWithPassword({
      email: phoneToEmail(phone),
      password,
    });
    setBusy(false);
    if (err) {
      setError("Invalid phone number or password.");
      return;
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 font-body relative">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div
            className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-maroon text-maroon font-display text-xl mb-4"
            style={{ boxShadow: "0 0 20px rgba(163,18,63,0.25)" }}
          >
            K
          </div>
          <p className="text-xs tracking-[0.2em] uppercase text-ink/50">Kariobangi South Primary and Junior School</p>
          <h1 className="font-display text-3xl text-ink mt-1">Welcome back</h1>
          <p className="text-sm text-ink/60 mt-1">Sign in with your phone number and password.</p>
        </div>

        <div className="glass-card p-6 space-y-4">
          <label className="block">
            <span className="text-xs font-medium text-ink/70">Phone Number</span>
            <input
              inputMode="numeric"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Enter phone number"
              className="mt-1 w-full glass-input"
              autoComplete="username"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-ink/70">Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submit()}
              placeholder="Enter password"
              className="mt-1 w-full glass-input"
              autoComplete="current-password"
            />
          </label>
          <button
            onClick={submit}
            disabled={busy}
            className="w-full glass-btn disabled:opacity-50"
          >
            {busy ? "Signing in…" : "Sign in"}
          </button>
          {error && <div className="text-sm text-maroon">{error}</div>}
          <p className="text-xs text-ink/40 text-center">
            Forgotten your password? Ask your admin to reset it — you can't change it yourself.
          </p>
        </div>
      </div>

      <p className="absolute bottom-4 left-0 right-0 text-center text-[11px] text-ink/25">
        © {new Date().getFullYear()} Kariobangi South Primary and Junior School. Made by Fredi.
      </p>
    </div>
  );
}
