"use client";

import { useEffect, useRef } from "react";
import { useAuth } from "@/lib/cognito/client";
import { LoadingIndicator } from "@/components/LoadingIndicator";

export default function LogoutPage() {
  const auth = useAuth();
  const hasSignedOut = useRef(false);

  useEffect(() => {
    if (hasSignedOut.current) return;
    hasSignedOut.current = true;
    auth.signOut("/");
  }, [auth]);

  return <LoadingIndicator message="Signing out..." />;
}
