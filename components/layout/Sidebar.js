
"use client";

import Link from "next/link";

import {
  LayoutDashboard,
  Wallet,
  ArrowLeftRight,
  Repeat2,
  CalendarDays,
  ChartNoAxesCombined,
  Tags,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";

const mainLinks = [
  { label: "Dashboard", href: "/", icon: LayoutDashboard },
  { label: "Accounts", href: "/accounts", icon: Wallet },
  { label: "Transactions", href: "/transactions", icon: ArrowLeftRight },
  { label: "Transfers", href: "/transfers", icon: Repeat2 },
  { label: "Calendar", href: "/calendar", icon: CalendarDays },
];

const managementLinks = [
  { label: "Reports", href: "/reports", icon: ChartNoAxesCombined },
  { label: "Particulars", href: "/particulars", icon: Tags },
  { label: "Settings", icon: Settings },
];

export default function Sidebar({
  pathname,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onClose,
}) {
  const isActive = (href) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <aside
      aria-label="Main navigation"
      className={[
        "fixed inset-y-0 left-0 z-50 flex h-dvh w-[276px] max-w-[86vw] shrink-0 flex-col border-r border-slate-200 bg-white transition-all duration-300",
        collapsed ? "lg:w-[84px]" : "lg:w-[276px]",
        mobileOpen ? "translate-x-0" : "-translate-x-full",
        "lg:sticky lg:top-0 lg:bottom-auto lg:h-screen lg:max-w-none lg:translate-x-0",
      ].join(" ")}
    >
      {/* BRAND */}
      <div className="flex h-[76px] shrink-0 items-center border-b border-slate-100 px-5">
        <Link
          href="/"
          onClick={onClose}
          className="flex min-w-0 items-center gap-3"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-white shadow-sm">
            <Wallet size={21} />
          </div>

          <div className={collapsed ? "lg:hidden" : ""}>
            <p className="text-sm font-extrabold tracking-[0.12em] text-slate-900">
              XO CASHBOOK
            </p>
            <p className="mt-0.5 text-[10px] font-medium tracking-wide text-slate-400">
              FINANCIAL WORKSPACE
            </p>
          </div>
        </Link>

        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          className="ml-auto rounded-lg lg:hidden"
          aria-label="Close sidebar"
        >
          <X size={19} />
        </Button>
      </div>

      {/* NAVIGATION */}
      <nav className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-6">
        <p
          className={`mb-3 px-3 text-[10px] font-bold tracking-[0.15em] text-slate-400 ${
            collapsed ? "lg:hidden" : ""
          }`}
        >
          WORKSPACE
        </p>

        <div className="space-y-1">
          {mainLinks.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                title={collapsed ? item.label : undefined}
                aria-current={active ? "page" : undefined}
                className={[
                  "group flex items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-semibold transition-all",
                  collapsed ? "lg:justify-center lg:px-0" : "",
                  active
                    ? "bg-slate-950 text-white shadow-sm"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-900",
                ].join(" ")}
              >
                <Icon
                  size={19}
                  strokeWidth={active ? 2.3 : 1.9}
                  className="shrink-0"
                />

                <span className={collapsed ? "lg:hidden" : ""}>
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>

        {/* MANAGEMENT */}
        <div className="mb-3 mt-9">
          <p
            className={`px-3 text-[10px] font-bold tracking-[0.15em] text-slate-400 ${
              collapsed ? "lg:hidden" : ""
            }`}
          >
            MANAGEMENT
          </p>
        </div>

        <div className="space-y-1">
          {managementLinks.map((item) => {
            const Icon = item.icon;

            // Functional Reports link
            if (item.href) {
              const active = isActive(item.href);

              return (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={onClose}
                  title={collapsed ? item.label : undefined}
                  aria-current={active ? "page" : undefined}
                  className={[
                    "group flex items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-semibold transition-all",
                    collapsed ? "lg:justify-center lg:px-0" : "",
                    active
                      ? "bg-slate-950 text-white shadow-sm"
                      : "text-slate-500 hover:bg-slate-100 hover:text-slate-900",
                  ].join(" ")}
                >
                  <Icon
                    size={19}
                    strokeWidth={active ? 2.3 : 1.9}
                    className="shrink-0"
                  />

                  <span className={collapsed ? "lg:hidden" : ""}>
                    {item.label}
                  </span>
                </Link>
              );
            }

            // Coming soon links
            return (
              <div
                key={item.label}
                title={`${item.label} - Coming soon`}
                className={[
                  "flex cursor-not-allowed items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-medium text-slate-400 opacity-75",
                  collapsed ? "lg:justify-center lg:px-0" : "",
                ].join(" ")}
              >
                <Icon size={19} className="shrink-0" />

                <span className={collapsed ? "lg:hidden" : ""}>
                  {item.label}
                </span>

                <span
                  className={`ml-auto rounded-md bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-400 ${
                    collapsed ? "lg:hidden" : ""
                  }`}
                >
                  Soon
                </span>
              </div>
            );
          })}
        </div>
      </nav>

      {/* SIDEBAR FOOTER */}
      <div className="shrink-0 border-t border-slate-100 p-3">
        <div
          className={`mb-3 rounded-xl bg-slate-50 p-3 ${
            collapsed ? "lg:hidden" : ""
          }`}
        >
          <p className="text-xs font-bold text-slate-700">
            XO Cashbook
          </p>

          <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
            Your financial workspace, organized.
          </p>
        </div>

        {/* DESKTOP COLLAPSE CONTROL */}
        <div className="hidden items-center justify-between lg:flex">
          <span
            className={`text-[11px] font-medium text-slate-400 ${
              collapsed ? "hidden" : ""
            }`}
          >
            Collapse sidebar
          </span>

          <Button
            variant="ghost"
            size="icon"
            onClick={onToggleCollapse}
            className="rounded-lg text-slate-500 hover:bg-slate-100"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen size={18} />
            ) : (
              <PanelLeftClose size={18} />
            )}
          </Button>
        </div>
      </div>
    </aside>
  );
}
