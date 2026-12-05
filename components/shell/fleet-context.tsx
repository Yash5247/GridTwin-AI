"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { DEMO_UNIT_ID, fleet, fleetSummaries, type FleetUnit } from "@/lib/fleet";

type Summary = ReturnType<typeof fleetSummaries>[number];

type FleetContextValue = {
  summaries: Summary[];
  selected: FleetUnit;
  summary: Summary;
  select: (id: string) => void;
};

const FleetContext = createContext<FleetContextValue | null>(null);

export function FleetProvider({ children }: { children: React.ReactNode }) {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const summaries = useMemo(() => fleetSummaries(), []);
  const requested = params.get("unit");
  const initial = summaries.find((item) => item.unit.id === requested)?.unit.id ?? summaries[0]?.unit.id ?? DEMO_UNIT_ID;
  const [selectedId, setSelectedId] = useState(initial);

  useEffect(() => {
    if (requested && fleet.transformers.some((unit) => unit.id === requested)) setSelectedId(requested);
  }, [requested]);

  const summary = summaries.find((item) => item.unit.id === selectedId) ?? summaries[0];
  const select = (id: string) => {
    setSelectedId(id);
    const next = new URLSearchParams(params.toString());
    next.set("unit", id);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };
  const value = { summaries, selected: summary.unit, summary, select };
  return <FleetContext.Provider value={value}>{children}</FleetContext.Provider>;
}

export function useFleet() {
  const value = useContext(FleetContext);
  if (!value) throw new Error("Fleet tools are only available inside the product shell.");
  return value;
}
