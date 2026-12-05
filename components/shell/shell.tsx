"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { Activity, BookOpen, Compass, GitBranch, LineChart, SlidersHorizontal, Target } from "lucide-react";
import { FleetProvider, useFleet } from "@/components/shell/fleet-context";
import { cn } from "@/lib/cn";
import { formatPercent } from "@/lib/format";
import { maintenanceDelayed, SHIFT } from "@/lib/shift";

const links = [
  { href: "/demo", label: "Guided demo", icon: Compass },
  { href: "/command", label: "Command", icon: Activity },
  { href: "/causal", label: "Causal lab", icon: GitBranch },
  { href: "/simulate", label: "Simulator", icon: SlidersHorizontal },
  { href: "/optimize", label: "Optimizer", icon: Target },
  { href: "/lab", label: "Evaluation", icon: LineChart },
  { href: "/methodology", label: "Method", icon: BookOpen },
];

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="p-8 text-muted">Loading the fleet…</div>}>
      <FleetProvider>
        <ShellFrame>{children}</ShellFrame>
      </FleetProvider>
    </Suspense>
  );
}

function ShellFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { summaries, selected, summary, select } = useFleet();
  const delayed = maintenanceDelayed(selected.id);

  return (
    <div className="min-h-screen md:grid md:grid-cols-[205px_minmax(0,1fr)]">
      <aside className="border-b border-line bg-panel md:sticky md:top-0 md:h-screen md:border-b-0 md:border-r">
        <div className="px-4 py-4">
          <Link href="/" className="block">
            <div className="text-[11px] tracking-[0.22em] text-cyan">GRIDTWIN</div>
            <div className="mt-1 text-sm text-muted">Operations</div>
          </Link>
        </div>
        <nav aria-label="Product navigation" className="flex gap-1 overflow-x-auto px-2 pb-3 md:block md:space-y-1">
          {links.map((link) => {
            const active = pathname === link.href;
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                href={`${link.href}?unit=${selected.id}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-sm text-muted",
                  active && "border-l-2 border-amber bg-panel2 text-white",
                )}
              >
                <Icon size={16} aria-hidden />
                {link.label}
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className="min-w-0">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 md:px-6">
          <label className="flex min-w-0 flex-1 items-center gap-2 text-sm">
            <span className="kicker">Asset</span>
            <select className="field max-w-xs" value={selected.id} aria-label="Selected transformer" onChange={(event) => select(event.target.value)}>
              {summaries.map((item) => (
                <option key={item.unit.id} value={item.unit.id}>
                  {item.unit.id} {item.unit.name} · {formatPercent(item.mean)} 24h
                </option>
              ))}
            </select>
          </label>
          <p className="text-sm text-muted">
            <span className="mono text-white">{formatPercent(summary.mean)}</span> structural 24h
            {delayed ? ` · maintenance in ${SHIFT.delayHours}h` : ""}
          </p>
          <div className="flex gap-2 text-sm">
            <Link className="rounded-md border border-line px-3 py-1.5" href={`/simulate?unit=${selected.id}`}>Simulator</Link>
            <Link className="rounded-md bg-amber px-3 py-1.5 font-medium text-ink" href={`/optimize?unit=${selected.id}`}>Optimizer</Link>
          </div>
        </header>
        <main className="px-4 py-5 md:px-6 md:py-6">{children}</main>
      </div>
    </div>
  );
}
