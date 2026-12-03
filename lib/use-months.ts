"use client";

import { useCallback, useEffect, useState } from "react";
import { getDefaultMonth, getMonthOptions, isValidMonth } from "./months";

export function useMonthSelection() {
  const [monthOptions, setMonthOptions] = useState<string[]>(() =>
    getMonthOptions()
  );
  const [month, setMonthState] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const q = new URLSearchParams(window.location.search).get("month");
      if (isValidMonth(q)) return q;
    }
    return getDefaultMonth();
  });

  useEffect(() => {
    let active = true;
    const urlMonth =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("month")
        : null;

    fetch("/api/rosters")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!active || !j?.rosters) return;
        const rosterMonths = (j.rosters as Array<{ month: string }>).map(
          (r) => r.month
        );
        const opts = getMonthOptions(rosterMonths);
        setMonthOptions(opts);
        if (!isValidMonth(urlMonth)) {
          setMonthState(getDefaultMonth(rosterMonths));
        }
      })
      .catch(() => {
        // Keep current month options if /api/rosters fails (e.g. unauthenticated)
      });

    return () => {
      active = false;
    };
  }, []);

  const setMonth = useCallback((next: string) => {
    if (!isValidMonth(next)) return;
    setMonthState(next);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("month", next);
      window.history.replaceState({}, "", url.toString());
    }
  }, []);

  return { month, setMonth, monthOptions };
}
