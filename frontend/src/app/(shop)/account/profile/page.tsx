"use client";

import { useEffect, useState, type FormEvent } from "react";
import { LoaderCircle } from "lucide-react";
import { useAuth } from "../../../../hooks/useAuth";
import { useToast } from "../../../../hooks/useToast";
import { api, ApiError } from "../../../../utils/api";
import FormField, { inputClass, inputErrorClass, primaryButton } from "../../../../components/ui/FormField";
import { Skeleton } from "../../../../components/Skeletons";

export default function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ first_name: "", last_name: "", email: "", phone: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) setForm({ first_name: user.first_name, last_name: user.last_name, email: user.email, phone: user.phone });
  }, [user]);

  if (!user) return <Skeleton className="h-96 rounded-3xl" />;

  const set = (k: keyof typeof form, v: string) => { setForm((f) => ({ ...f, [k]: v })); setErrors((e) => ({ ...e, [k]: "" })); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found: Record<string, string> = {};
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) found.email = "Enter a valid email address.";
    if (form.phone && !/^\+?\d{7,15}$/.test(form.phone.replace(/[\s\-()]/g, ""))) found.phone = "Enter a valid phone number (7-15 digits).";
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await api.patch("/api/auth/me/", form);
      await refreshUser();
      toast.success("Profile updated");
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.field) setErrors({ [apiErr.field]: apiErr.message }); else toast.error(apiErr.message);
    } finally {
      setBusy(false);
    }
  };

  const cls = (k: string) => `${inputClass} ${errors[k] ? inputErrorClass : ""}`;
  return (
    <div>
      <h1 className="text-3xl font-extrabold">Profile</h1>
      <p className="mt-1 text-ink-500">Your personal information.</p>
      <form onSubmit={submit} noValidate className="mt-6 grid gap-5 rounded-3xl bg-white p-6 sm:grid-cols-2 sm:p-8">
        <FormField id="p-user" label="Username" hint="Usernames cannot be changed.">
          <input id="p-user" className={inputClass} value={user.username} disabled />
        </FormField>
        <FormField id="p-email" label="Email" required error={errors.email}>
          <input id="p-email" type="email" className={cls("email")} value={form.email} onChange={(e) => set("email", e.target.value)} aria-describedby="p-email-error" />
        </FormField>
        <FormField id="p-first" label="First name" error={errors.first_name}>
          <input id="p-first" className={cls("first_name")} value={form.first_name} onChange={(e) => set("first_name", e.target.value)} autoComplete="given-name" />
        </FormField>
        <FormField id="p-last" label="Last name" error={errors.last_name}>
          <input id="p-last" className={cls("last_name")} value={form.last_name} onChange={(e) => set("last_name", e.target.value)} autoComplete="family-name" />
        </FormField>
        <FormField id="p-phone" label="Phone" error={errors.phone} className="sm:col-span-2">
          <input id="p-phone" type="tel" className={cls("phone")} value={form.phone} onChange={(e) => set("phone", e.target.value)} autoComplete="tel" aria-describedby="p-phone-error" />
        </FormField>
        <div className="sm:col-span-2">
          <button type="submit" disabled={busy} className={primaryButton}>
            {busy && <LoaderCircle size={16} className="animate-spin" />} Save changes
          </button>
        </div>
      </form>
    </div>
  );
}
