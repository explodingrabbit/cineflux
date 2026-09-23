"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { consumeLogoutReturnTo } from "@/lib/cognito/client";
import { LoadingIndicator } from "@/components/LoadingIndicator";

export default function SignedOutPage() {
  const router = useRouter();

  useEffect(() => {
    const returnTo = consumeLogoutReturnTo();
    router.replace(returnTo ?? "/search");
  }, [router]);

  return <LoadingIndicator message="Signing out..." />;
}
