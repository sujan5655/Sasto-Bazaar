"use client";

import { useState, type FormEvent } from "react";
import { Eye, EyeOff, LoaderCircle, LogOut } from "lucide-react";
import { useAuth } from "../../../../hooks/useAuth";
import { useToast } from "../../../../hooks/useToast";
import { api, ApiError } from "../../../../utils/api";
import FormField, { inputClass, inputErrorClass, outlineButton, primaryButton } from "../../../../components/ui/FormField";

function strength(pw: string) {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++;
  return score;
}
const LABELS = ["Too short", "Weak", "Fair", "Good", "Strong"];
const COLORS = ["bg-ink-200", "bg-rhodo", "bg-marigold", "bg-sky", "bg-leaf"];

export default function SettingsPage() {
  const { logout } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ current_password: "", new_password: "", new_password2: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const score = strength(form.new_password);

  const set = (k: keyof typeof form, v: string) => { setForm((f) => ({ ...f, [k]: v })); setErrors((e) => ({ ...e, [k]: "" })); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found: Record<string, string> = {};
    if (!form.current_password) found.current_password = "Enter your current password.";
    if (form.new_password.length < 8) found.new_password = "Use at least 8 characters.";
    if (form.new_password !== form.new_password2) found.new_password2 = "The new passwords do not match.";
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await api.post("/api/auth/change-password/", form);
      toast.success("Password changed");
      setForm({ current_password: "", new_password: "", new_password2: "" });
    } catch (err) {
      const apiErr = err as ApiError;
      const details = apiErr.data as Record<string, string[]> | null;
      if (apiErr.field && details?.[apiErr.field]) setErrors({ [apiErr.field]: String(details[apiErr.field][0] ?? apiErr.message) });
      else toast.error(apiErr.message);
    } finally {
      setBusy(false);
    }
  };

  const type = show ? "text" : "password";
  const cls = (k: string) => `${inputClass} ${errors[k] ? inputErrorClass : ""}`;
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-extrabold">Account settings</h1>
        <p className="mt-1 text-ink-500">Keep your account secure.</p>
      </div>

      <form onSubmit={submit} noValidate className="max-w-xl space-y-5 rounded-3xl bg-white p-6 sm:p-8" aria-labelledby="pw-h">
        <div className="flex items-center justify-between">
          <h2 id="pw-h" className="text-lg font-bold">Change password</h2>
          <button type="button" onClick={() => setShow((s) => !s)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-500 hover:text-ink">
            {show ? <EyeOff size={16} /> : <Eye size={16} />} {show ? "Hide" : "Show"}
          </button>
        </div>
        <FormField id="pw-cur" label="Current password" required error={errors.current_password}>
          <input id="pw-cur" type={type} className={cls("current_password")} value={form.current_password} onChange={(e) => set("current_password", e.target.value)} autoComplete="current-password" aria-describedby="pw-cur-error" />
        </FormField>
        <FormField id="pw-new" label="New password" required error={errors.new_password}>
          <input id="pw-new" type={type} className={cls("new_password")} value={form.new_password} onChange={(e) => set("new_password", e.target.value)} autoComplete="new-password" aria-describedby="pw-new-error" />
          {form.new_password && (
            <div className="mt-2" aria-live="polite">
              <div className="flex gap-1">{[1, 2, 3, 4].map((n) => <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= score ? COLORS[score] : "bg-ink-100"}`} />)}</div>
              <p className="mt-1 text-xs text-ink-500">{LABELS[score]} — mix upper/lower case, numbers and symbols.</p>
            </div>
          )}
        </FormField>
        <FormField id="pw-new2" label="Confirm new password" required error={errors.new_password2}>
          <input id="pw-new2" type={type} className={cls("new_password2")} value={form.new_password2} onChange={(e) => set("new_password2", e.target.value)} autoComplete="new-password" aria-describedby="pw-new2-error" />
        </FormField>
        <button type="submit" disabled={busy} className={primaryButton}>
          {busy && <LoaderCircle size={16} className="animate-spin" />} Update password
        </button>
      </form>

      <section className="max-w-xl rounded-3xl bg-white p-6 sm:p-8" aria-labelledby="so-h">
        <h2 id="so-h" className="text-lg font-bold">Sign out</h2>
        <p className="mt-1 text-sm text-ink-500">Sign out of Sasto Bazaar on this device.</p>
        <button type="button" onClick={logout} className={`${outlineButton} mt-4`}><LogOut size={16} /> Log out</button>
      </section>
    </div>
  );
}
