
import Link from "next/link";

import {
  Wallet,
  ArrowLeftRight,
  Repeat2,
  CalendarDays,
  ArrowUpRight,
  ChartNoAxesCombined,
  Sparkles,
} from "lucide-react";

const shortcuts = [
  {
    title: "Accounts",
    description: "Manage your cash and bank accounts.",
    href: "/accounts",
    icon: Wallet,
    iconStyle: "bg-blue-50 text-blue-600",
  },
  {
    title: "Transactions",
    description: "Record received and payment entries.",
    href: "/transactions",
    icon: ArrowLeftRight,
    iconStyle: "bg-emerald-50 text-emerald-600",
  },
  {
    title: "Transfers",
    description: "Move funds between your accounts.",
    href: "/transfers",
    icon: Repeat2,
    iconStyle: "bg-orange-50 text-orange-600",
  },
  {
    title: "Cashbook Calendar",
    description: "View daily financial activity and balances.",
    href: "/calendar",
    icon: CalendarDays,
    iconStyle: "bg-violet-50 text-violet-600",
  },
];

export default function Home() {
  return (
    <div className="space-y-7">

      {/* WELCOME SECTION */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 px-6 py-9 text-white shadow-lg sm:px-9 sm:py-12">

        <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-indigo-500/20 blur-3xl" />

        <div className="pointer-events-none absolute -bottom-28 right-1/3 h-64 w-64 rounded-full bg-blue-500/10 blur-3xl" />

        <div className="relative z-10 max-w-2xl">

          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[10px] font-bold tracking-[0.15em] text-indigo-200">
            <Sparkles size={13} />
            XO CASHBOOK WORKSPACE
          </div>

          <h2 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
            Your finances,
            <span className="block text-indigo-300">
              in clear view.
            </span>
          </h2>

          <p className="mt-4 max-w-lg text-sm leading-7 text-slate-300">
            Manage your cash, bank accounts, daily transactions and
            financial records from one organized workspace.
          </p>

          <div className="mt-7 flex flex-wrap gap-3">

            <Link
              href="/transactions"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-5 text-xs font-bold text-slate-950 transition hover:bg-indigo-50"
            >
              Open Transactions
              <ArrowUpRight size={16} />
            </Link>

            <Link
              href="/calendar"
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 text-xs font-semibold text-white transition hover:bg-white/15"
            >
              View Cashbook Calendar
            </Link>

          </div>
        </div>
      </section>

      {/* QUICK ACCESS */}
      <section className="space-y-4">

        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Quick Access
          </h2>

          <p className="mt-1 text-xs text-slate-500">
            Access your main accounting features.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

          {shortcuts.map((item) => {
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                className="group rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-indigo-200 hover:shadow-md"
              >
                <div className="flex items-center justify-between">

                  <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${item.iconStyle}`}>
                    <Icon size={21} />
                  </div>

                  <ArrowUpRight
                    size={18}
                    className="text-slate-300 transition group-hover:text-indigo-600"
                  />

                </div>

                <h3 className="mt-5 text-sm font-bold text-slate-900">
                  {item.title}
                </h3>

                <p className="mt-2 text-xs leading-6 text-slate-500">
                  {item.description}
                </p>

              </Link>
            );
          })}

        </div>
      </section>

      {/* UPCOMING ANALYTICS */}
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">

        <div className="flex items-start gap-4">

          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <ChartNoAxesCombined size={21} />
          </div>

          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Financial Analytics Dashboard
            </h3>

            <p className="mt-1 max-w-xl text-xs leading-6 text-slate-500">
              Detailed financial KPIs, cash flow charts, account
              breakdowns and reporting insights will be added in
              the upcoming Analytics phase.
            </p>
          </div>

        </div>

        <span className="w-fit shrink-0 rounded-lg bg-indigo-50 px-3 py-2 text-[10px] font-bold text-indigo-600">
          PLANNED · PHASE 12
        </span>

      </section>

    </div>
  );
}
