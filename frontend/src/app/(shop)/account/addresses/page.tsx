"use client";

import { useApi } from "../../../../hooks/useApi";
import AddressBook from "../../../../components/checkout/AddressBook";
import { ErrorState } from "../../../../components/ui/States";
import { ListSkeleton } from "../../../../components/Skeletons";
import type { Address } from "../../../../types";

export default function AddressesPage() {
  const { data, loading, error, reload } = useApi<Address[]>("/api/addresses/");
  return (
    <div>
      <h1 className="text-3xl font-extrabold">Shipping addresses</h1>
      <p className="mt-1 text-ink-500">Saved addresses make checkout one click faster.</p>
      <div className="mt-6">
        {loading ? <ListSkeleton rows={2} className="h-36" /> : error ? <ErrorState message={error} onRetry={reload} /> : <AddressBook addresses={data ?? []} onChanged={reload} />}
      </div>
    </div>
  );
}
