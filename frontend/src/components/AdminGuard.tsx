"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "../hooks/useAuth";

/**
 * Client-side gate for /admin. This is only a convenience: the Django API
 * independently rejects every /api/admin/ request from non-staff users, so
 * hiding the UI is never what protects the data.
 */
export default function AdminGuard({ children }: { children: ReactNode }) {
  const { user, ready, isAdmin } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (ready && !user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [ready, user, router, pathname]);

  if (!ready || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper" aria-busy="true" aria-label="Checking access">
        <div className="skeleton h-12 w-12 rounded-2xl" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-paper px-6 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-rhodo-100 text-rhodo">
          <ShieldAlert size={28} />
        </span>
        <h1 className="mt-5 text-2xl font-bold">Administrator access only</h1>
        <p className="mt-2 max-w-sm text-ink-500">
          You are signed in as {user.username}, which does not have access to the store dashboard.
        </p>
        <Link href="/" className="mt-6 inline-flex h-11 items-center rounded-full bg-ink px-6 text-sm font-semibold text-white">
          Back to the shop
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}
