"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { LandingPage } from "@/components/LandingPage";

export default function WelcomePage() {
  const router = useRouter();
  return <LandingPage onViewerSignedIn={() => router.push("/overview")} />;
}
