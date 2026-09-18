"use client";

import { useEffect } from "react";
import { useAuth } from "@/lib/cognito/client";
import { useRouter } from "next/navigation";
import { LoadingIndicator } from "@/components/LoadingIndicator";

export default function AuthCallbackPage() {
  const auth = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (auth.isAuthenticated) {
      const { returnTo } = (auth.user?.state as { returnTo?: string }) ?? {};
      router.replace(returnTo ?? "/search");
    }
  }, [auth.isAuthenticated, auth.user, router]);

  if (auth.error) {
    return <p>Sign-in failed: {auth.error.message}</p>;
  }

  return <LoadingIndicator message="Signing in..." />;
}
