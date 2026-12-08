"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getAccessToken } from "../utils/auth";

interface PrivateRouterProps {
  children: ReactNode;
  redirectTo?: string;
}

export default function PrivateRouter({
  children,
  redirectTo = "/login",
}: PrivateRouterProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    if (getAccessToken()) {
      setAllowed(true);
    } else {
      // remember where the visitor was going so login can bring them back
      router.replace(`${redirectTo}?next=${encodeURIComponent(pathname)}`);
    }
  }, [redirectTo, router, pathname]);

  return allowed ? <>{children}</> : null;
}
