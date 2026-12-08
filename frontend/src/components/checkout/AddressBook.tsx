"use client";

import { useState } from "react";
import { CircleCheck, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import AddressForm from "./AddressForm";
import ConfirmDialog from "../ui/ConfirmDialog";
import { useToast } from "../../hooks/useToast";
import { api, ApiError } from "../../utils/api";
import type { Address, AddressInput } from "../../types";

interface AddressBookProps {
  addresses: Address[];
  onChanged: () => void;
  /** Checkout mode: cards are selectable. Account mode: cards are managed. */
  selectedId?: number | null;
  onSelect?: (id: number | null) => void;
}

/** Add / edit / delete / choose saved addresses. Used by checkout and the account page. */
export default function AddressBook({ addresses, onChanged, selectedId, onSelect }: AddressBookProps) {
  const toast = useToast();
  const [editing, setEditing] = useState<Address | "new" | null>(null);
  const [serverError, setServerError] = useState<{ field?: string; message: string } | null>(null);
  const [deleting, setDeleting] = useState<Address | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const selectable = !!onSelect;

  const save = async (value: AddressInput, makeDefault: boolean) => {
    setServerError(null);
    try {
      if (editing && editing !== "new") {
        await api.patch(`/api/addresses/${editing.id}/`, { ...value, is_default: makeDefault });
        toast.success("Address updated");
      } else {
        const created = await api.post<Address>("/api/addresses/", { ...value, is_default: makeDefault });
        toast.success("Address saved");
        onSelect?.(created.id);
      }
      setEditing(null);
      onChanged();
    } catch (e) {
      const err = e as ApiError;
      setServerError({ field: err.field, message: err.message });
    }
  };

  const makeDefault = async (a: Address) => {
    try {
      await api.post(`/api/addresses/${a.id}/default/`);
      toast.success("Default address updated");
      onChanged();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await api.del(`/api/addresses/${deleting.id}/`);
      toast.success("Address deleted");
      if (selectedId === deleting.id) onSelect?.(null);
      setDeleting(null);
      onChanged();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setDeleteBusy(false);
    }
  };

  if (editing) {
    return (
      <div className="rounded-3xl border border-ink-100 bg-white p-5 sm:p-6">
        <h3 className="mb-4 text-lg font-bold">{editing === "new" ? "New address" : "Edit address"}</h3>
        <AddressForm
          initial={editing === "new" ? null : editing}
          onSubmit={save}
          onCancel={() => { setEditing(null); setServerError(null); }}
          serverError={serverError}
        />
      </div>
    );
  }

  return (
    <div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {addresses.map((a) => {
          const active = selectable && selectedId === a.id;
          return (
            <li
              key={a.id}
              className={`relative rounded-2xl border p-4 transition ${
                active ? "border-ink bg-marigold-100/60 ring-1 ring-ink" : "border-ink-200 bg-white hover:border-ink-300"
              }`}
            >
              {selectable && (
                <button
                  type="button"
                  onClick={() => onSelect?.(a.id)}
                  aria-pressed={active}
                  aria-label={`Ship to ${a.label || a.full_name}`}
                  className="absolute inset-0 rounded-2xl"
                />
              )}
              <div className="flex items-start justify-between gap-2">
                <p className="flex items-center gap-2 font-semibold">
                  <MapPin size={16} className="shrink-0" />
                  {a.label || a.full_name}
                  {a.is_default && <span className="rounded-full bg-ink px-2 py-0.5 text-[11px] font-semibold text-white">Default</span>}
                </p>
                {active && <CircleCheck size={20} className="text-leaf" />}
              </div>
              <p className="mt-2 text-sm leading-relaxed text-ink-500">
                {a.full_name}<br />
                {a.address_line}<br />
                {a.city}, {a.state} {a.postal_code}<br />
                {a.country} · {a.phone}
              </p>
              <div className="relative z-10 mt-3 flex flex-wrap gap-1 text-sm">
                <button type="button" onClick={() => setEditing(a)} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 font-medium hover:bg-ink-100">
                  <Pencil size={14} /> Edit
                </button>
                <button type="button" onClick={() => setDeleting(a)} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 font-medium text-rhodo hover:bg-rhodo-100">
                  <Trash2 size={14} /> Delete
                </button>
                {!a.is_default && (
                  <button type="button" onClick={() => makeDefault(a)} className="rounded-full px-3 py-1.5 font-medium hover:bg-ink-100">
                    Make default
                  </button>
                )}
              </div>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            onClick={() => { setServerError(null); setEditing("new"); }}
            className="flex h-full min-h-32 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-ink-200 p-4 text-sm font-semibold text-ink-500 transition hover:border-ink hover:text-ink"
          >
            <Plus size={22} /> Add new address
          </button>
        </li>
      </ul>
      <ConfirmDialog
        open={!!deleting}
        tone="danger"
        title="Delete this address?"
        description={deleting ? `${deleting.address_line}, ${deleting.city} will be removed from your address book. Past orders are not affected.` : undefined}
        confirmLabel="Delete address"
        loading={deleteBusy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
