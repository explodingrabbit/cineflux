"use client";

import { Suspense, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { saveForceAccountPicker, useAuth } from "@/lib/cognito/client";
import { LoadingIndicator } from "@/components/LoadingIndicator";

function LogoutPageInner() {
  const auth = useAuth();
  const searchParams = useSearchParams();
  const hasSignedOut = useRef(false);

  useEffect(() => {
    if (hasSignedOut.current) return;
    hasSignedOut.current = true;
    // Undocumented escape hatch (no UI links here) for the rare case someone
    // deliberately wants to switch Google accounts rather than silently
    // resuming whichever one is still signed into Google in this browser.
    if (searchParams.get("switchAccount")) saveForceAccountPicker();
    auth.signOut("/");
  }, [auth, searchParams]);

  return <LoadingIndicator message="Signing out..." />;
}

export default function LogoutPage() {
  return (
    <Suspense fallback={<LoadingIndicator message="Signing out..." />}>
      <LogoutPageInner />
    </Suspense>
  );
}
