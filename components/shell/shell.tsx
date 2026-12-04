"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { Activity, BookOpen, GitBranch, LineChart, SlidersHorizontal, Target } from "lucide-react";
import { FleetProvider } from "@/components/shell/fleet-context";
import { cn } from "@/lib/cn";

const links = [
  { href: "/command", label: "Command", icon: Activity },
  { href: "/causal", label: "Causal lab", icon: GitBranch },
  { href: "/simulate", label: "Simulator", icon: SlidersHorizontal },
  { href: "/optimize", label: "Optimizer", icon: Target },
  { href: "/lab", label: "Evaluation", icon: LineChart },
  { href: "/methodology", label: "Method", icon: BookOpen },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <Suspense fallback={<div className="p-8 text-muted">Loading the fleet…</div>}>
      <FleetProvider>
        <div className="min-h-screen md:grid md:grid-cols-[205px_minmax(0,1fr)]">
          <aside className="border-b border-white/10 bg-panel md:min-h-screen md:border-b-0 md:border-r">
            <div className="flex items-center justify-between px-5 py-5 md:block">
              <Link href="/" className="block">
                <div className="text-[11px] tracking-[0.22em] text-cyan">GRIDTWIN</div>
                <div className="mt-1 text-sm text-muted">Causal digital twin</div>
              </Link>
            </div>
            <nav aria-label="Product navigation" className="flex gap-1 overflow-x-auto px-3 pb-3 md:block md:space-y-1 md:px-3">
              {links.map((link) => {
                const active = pathname === link.href;
                const Icon = link.icon;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-sm text-muted",
                      active && "border-l-2 border-amber bg-panel2 text-white",
                    )}
                  >
                    <Icon size={16} />
                    {link.label}
                  </Link>
                );
              })}
            </nav>
            <div className="hidden px-5 pb-6 md:block">
              <div className="mt-8 rounded-md border border-white/10 p-3 text-xs leading-5 text-muted">
                SNH-AI-01 · CausalTwin
                <br />
                Synthetic research prototype.
              </div>
            </div>
          </aside>
          <main className="px-4 py-6 md:px-8 md:py-8">{children}</main>
        </div>
      </FleetProvider>
    </Suspense>
  );
}
