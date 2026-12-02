"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { LandingPage } from "@/components/LandingPage";

export default function HomePage() {
  const router = useRouter();
  return <LandingPage onViewerSignedIn={() => router.push("/overview")} />;
}
