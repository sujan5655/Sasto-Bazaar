"use client";

import { useState, type FormEvent } from "react";
import { LoaderCircle } from "lucide-react";
import FormField, { inputClass, inputErrorClass, primaryButton, outlineButton } from "../ui/FormField";
import type { Address, AddressInput } from "../../types";

export type AddressErrors = Partial<Record<keyof AddressInput, string>>;

export const EMPTY_ADDRESS: AddressInput = {
  label: "",
  full_name: "",
  phone: "",
  email: "",
  address_line: "",
  city: "",
  state: "",
  postal_code: "",
  country: "Nepal",
};

const PHONE_RE = /^\+?\d{7,15}$/;
const POSTAL_RE = /^[A-Za-z0-9][A-Za-z0-9 -]{1,12}$/;

/** Same rules the API enforces, so users get instant feedback. */
export function validateAddress(a: AddressInput, withRecipient = true): AddressErrors {
  const e: AddressErrors = {};
  if (withRecipient && a.full_name.trim().length < 2) e.full_name = "Enter the recipient name.";
  if (withRecipient && !PHONE_RE.test(a.phone.replace(/[\s\-()]/g, ""))) e.phone = "Enter a valid phone number (7-15 digits).";
  if (!a.address_line.trim()) e.address_line = "Enter your street address.";
  if (!a.city.trim()) e.city = "Enter your city.";
  if (!a.state.trim()) e.state = "Enter your state / province.";
  if (!POSTAL_RE.test(a.postal_code.trim())) e.postal_code = "Enter a valid postal code.";
  if (!a.country.trim()) e.country = "Enter your country.";
  return e;
}

interface AddressFormProps {
  initial?: Address | null;
  /** Show recipient name/phone/label (address book) or only the location fields (checkout). */
  withRecipient?: boolean;
  submitLabel?: string;
  onSubmit: (value: AddressInput, setDefault: boolean) => Promise<void>;
  onCancel?: () => void;
  showDefault?: boolean;
  serverError?: { field?: string; message: string } | null;
}

export default function AddressForm({
  initial,
  withRecipient = true,
  submitLabel = "Save address",
  onSubmit,
  onCancel,
  showDefault = true,
  serverError,
}: AddressFormProps) {
  const [form, setForm] = useState<AddressInput>(
    initial ? { ...EMPTY_ADDRESS, ...initial } : EMPTY_ADDRESS,
  );
  const [makeDefault, setMakeDefault] = useState(initial?.is_default ?? false);
  const [errors, setErrors] = useState<AddressErrors>({});
  const [busy, setBusy] = useState(false);

  const set = (k: keyof AddressInput, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };
  const err = (k: keyof AddressInput) =>
    errors[k] ?? (serverError?.field === k ? serverError.message : undefined);
  const cls = (k: keyof AddressInput) => `${inputClass} ${err(k) ? inputErrorClass : ""}`;

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const found = validateAddress(form, withRecipient);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await onSubmit(
        { ...form, phone: form.phone.replace(/[\s\-()]/g, "") },
        makeDefault,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {withRecipient && (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="addr-label" label="Label" hint="e.g. Home, Office" error={err("label")}>
            <input id="addr-label" className={cls("label")} value={form.label} onChange={(e) => set("label", e.target.value)} maxLength={50} />
          </FormField>
          <FormField id="addr-name" label="Recipient name" required error={err("full_name")}>
            <input id="addr-name" className={cls("full_name")} value={form.full_name} onChange={(e) => set("full_name", e.target.value)} autoComplete="name" aria-describedby="addr-name-error" />
          </FormField>
          <FormField id="addr-phone" label="Phone" required error={err("phone")} className="sm:col-span-2">
            <input id="addr-phone" type="tel" className={cls("phone")} value={form.phone} onChange={(e) => set("phone", e.target.value)} autoComplete="tel" placeholder="98XXXXXXXX" aria-describedby="addr-phone-error" />
          </FormField>
        </div>
      )}
      <FormField id="addr-line" label="Street address" required error={err("address_line")}>
        <input id="addr-line" className={cls("address_line")} value={form.address_line} onChange={(e) => set("address_line", e.target.value)} autoComplete="street-address" placeholder="House number, street, area" aria-describedby="addr-line-error" />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="addr-city" label="City" required error={err("city")}>
          <input id="addr-city" className={cls("city")} value={form.city} onChange={(e) => set("city", e.target.value)} autoComplete="address-level2" aria-describedby="addr-city-error" />
        </FormField>
        <FormField id="addr-state" label="State / province" required error={err("state")}>
          <input id="addr-state" className={cls("state")} value={form.state} onChange={(e) => set("state", e.target.value)} autoComplete="address-level1" aria-describedby="addr-state-error" />
        </FormField>
        <FormField id="addr-postal" label="Postal code" required error={err("postal_code")}>
          <input id="addr-postal" className={cls("postal_code")} value={form.postal_code} onChange={(e) => set("postal_code", e.target.value)} autoComplete="postal-code" aria-describedby="addr-postal-error" />
        </FormField>
        <FormField id="addr-country" label="Country" required error={err("country")}>
          <input id="addr-country" className={cls("country")} value={form.country} onChange={(e) => set("country", e.target.value)} autoComplete="country-name" aria-describedby="addr-country-error" />
        </FormField>
      </div>
      {showDefault && (
        <label className="flex cursor-pointer items-center gap-2.5 text-sm">
          <input type="checkbox" checked={makeDefault} onChange={(e) => setMakeDefault(e.target.checked)} className="h-4 w-4 accent-ink" />
          Use as my default address
        </label>
      )}
      {serverError && !serverError.field && (
        <p role="alert" className="text-sm font-medium text-rhodo">{serverError.message}</p>
      )}
      <div className="flex flex-wrap gap-3 pt-1">
        <button type="submit" disabled={busy} className={primaryButton}>
          {busy && <LoaderCircle size={16} className="animate-spin" />}
          {submitLabel}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} disabled={busy} className={outlineButton}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
