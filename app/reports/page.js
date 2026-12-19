
"use client";

import { useCallback, useEffect, useState } from "react";

import {
  FileSpreadsheet,
  FileText,
  RefreshCw,
  Wallet,
  TrendingUp,
  TrendingDown,
  ArrowLeftRight,
  Landmark,
  CalendarDays,
  Download,
} from "lucide-react";

const moneyFormatter = new Intl.NumberFormat("en-BD", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function todayDate() {
  const date = new Date();

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function money(value) {
  return `৳${moneyFormatter.format(Number(value || 0))}`;
}

function dateLabel(value) {
  if (!value) return "-";

  return new Date(`${value}T12:00:00`).toLocaleDateString(
    "en-GB",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }
  );
}

function buildParams(filters) {
  const params = new URLSearchParams();

  params.set("from", filters.from);
  params.set("to", filters.to);
  params.set("accountId", filters.accountId);
  params.set("accountType", filters.accountType);
  params.set("includeInactive", String(filters.includeInactive));

  return params.toString();
}

const summaryDefinitions = [
  {
    key: "openingBalance",
    label: "Opening Balance",
    icon: Wallet,
    color: "text-slate-700",
    bg: "bg-slate-100",
  },
  {
    key: "totalReceived",
    label: "Total Received",
    icon: TrendingUp,
    color: "text-emerald-700",
    bg: "bg-emerald-50",
  },
  {
    key: "totalPayment",
    label: "Total Payment",
    icon: TrendingDown,
    color: "text-rose-700",
    bg: "bg-rose-50",
  },
  {
    key: "transferIn",
    label: "Transfer In",
    icon: ArrowLeftRight,
    color: "text-blue-700",
    bg: "bg-blue-50",
  },
  {
    key: "transferOut",
    label: "Transfer Out",
    icon: ArrowLeftRight,
    color: "text-orange-700",
    bg: "bg-orange-50",
  },
  {
    key: "netCashFlow",
    label: "Net Cash Flow",
    icon: TrendingUp,
    color: "text-indigo-700",
    bg: "bg-indigo-50",
  },
];

export default function ReportsPage() {
  const [filters, setFilters] = useState({
  from: "",
  to: "",
  accountId: "all",
  accountType: "ALL",
  includeInactive: true,
});

  const [appliedFilters, setAppliedFilters] = useState(null);

  const [accounts, setAccounts] = useState([]);
  const [report, setReport] = useState(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // =========================================
  // LOAD ACCOUNTS
  // =========================================

  useEffect(() => {
    const controller = new AbortController();

    async function loadAccounts() {
      try {
        const response = await fetch("/api/accounts", {
          cache: "no-store",
          signal: controller.signal,
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || "Unable to load accounts."
          );
        }

        setAccounts(
          Array.isArray(result.data) ? result.data : []
        );

      } catch (err) {
        if (err.name !== "AbortError") {
          setError(err.message);
        }
      }
    }

    loadAccounts();

    return () => controller.abort();
  }, []);

  // =========================================
  // GENERATE REPORT
  // =========================================

  const loadReport = useCallback(async (selectedFilters) => {
    try {
      setLoading(true);
      setError("");

      const query = buildParams(selectedFilters);

      const response = await fetch(
        `/api/reports/summary?${query}`,
        {
          cache: "no-store",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Unable to generate report."
        );
      }

      setReport(result);
      setAppliedFilters({ ...selectedFilters });

    } catch (err) {
      setReport(null);
      setError(err.message);

    } finally {
      setLoading(false);
    }
  }, []);

  // =========================================
  // INITIAL REPORT - TODAY
  // =========================================

  useEffect(() => {
  const today = todayDate();

  const initialFilters = {
    from: today,
    to: today,
    accountId: "all",
    accountType: "ALL",
    includeInactive: true,
  };

  setFilters(initialFilters);
  loadReport(initialFilters);
}, [loadReport]);

  // =========================================
  // FILTER HANDLERS
  // =========================================

  function updateFilter(key, value) {
    setFilters((previous) => ({
      ...previous,
      [key]: value,
    }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    loadReport(filters);
  }

  function handleToday() {
    const today = todayDate();

    const next = {
      ...filters,
      from: today,
      to: today,
    };

    setFilters(next);
    loadReport(next);
  }

  const exportQuery = appliedFilters
    ? buildParams(appliedFilters)
    : "";

  // =========================================
  // RENDER
  // =========================================

  return (
    <main className="min-h-screen bg-[#f3f6fc] p-4 md:p-7">

      <div className="mx-auto max-w-[1600px] space-y-6">

        {/* PREMIUM HEADER */}

        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#101c3c] via-[#172c55] to-[#243e70] p-7 text-white shadow-xl md:p-9">

          <div className="absolute -right-20 -top-28 h-80 w-80 rounded-full bg-blue-400/10 blur-3xl" />

          <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-center">

            <div>
              <div className="mb-3 flex items-center gap-2 text-sm font-medium text-blue-200">
                <Landmark size={17} />
                XO CASHBOOK / FINANCIAL MANAGEMENT
              </div>

              <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
                Financial Reports
              </h1>

              <p className="mt-3 max-w-xl text-sm leading-6 text-blue-100/80">
                Complete financial insights, account summaries,
                transaction history and downloadable reports.
              </p>

              <div className="mt-5 flex flex-wrap gap-3 text-xs text-blue-100">
                <span className="rounded-full border border-white/15 bg-white/10 px-3 py-2">
                  <CalendarDays className="mr-2 inline" size={14} />
                  {appliedFilters
                    ? `${dateLabel(appliedFilters.from)} – ${dateLabel(appliedFilters.to)}`
                    : "Select reporting period"}
                </span>

                <span className="rounded-full border border-white/15 bg-white/10 px-3 py-2">
                  {report?.summary?.accountCount ?? 0} Accounts
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">

              <a
                href={
                  exportQuery
                    ? `/api/reports/export/pdf?${exportQuery}`
                    : "#"
                }
                aria-disabled={!report || loading}
                className={`flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 py-3 text-sm font-semibold transition hover:bg-white/20 ${
                  !report || loading
                    ? "pointer-events-none opacity-50"
                    : ""
                }`}
              >
                <FileText size={18} />
                Export PDF
              </a>

              <a
                href={
                  exportQuery
                    ? `/api/reports/export/excel?${exportQuery}`
                    : "#"
                }
                aria-disabled={!report || loading}
                className={`flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-[#172554] shadow-lg transition hover:bg-blue-50 ${
                  !report || loading
                    ? "pointer-events-none opacity-50"
                    : ""
                }`}
              >
                <FileSpreadsheet size={18} />
                Export Excel
              </a>

            </div>
          </div>
        </section>

        {/* FILTER PANEL */}

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">

          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Report Filters
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Select the period and accounts you want to analyse.
              </p>
            </div>

            <button
              type="button"
              onClick={handleToday}
              className="rounded-lg bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-100"
            >
              Today
            </button>
          </div>

          <form
            onSubmit={handleSubmit}
            className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5"
          >

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-600">
                From Date
              </label>

              <input
                type="date"
                value={filters.from}
                onChange={(e) => updateFilter("from", e.target.value)}
                required
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-600">
                To Date
              </label>

              <input
                type="date"
                value={filters.to}
                min={filters.from}
                onChange={(e) => updateFilter("to", e.target.value)}
                required
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-600">
                Account
              </label>

              <select
                value={filters.accountId}
                onChange={(e) => updateFilter("accountId", e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm outline-none focus:border-blue-500"
              >
                <option value="all">All Accounts</option>

                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-600">
                Account Type
              </label>

              <select
                value={filters.accountType}
                onChange={(e) => updateFilter("accountType", e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm outline-none focus:border-blue-500"
              >
                <option value="ALL">Cash & Bank</option>
                <option value="CASH">Cash Only</option>
                <option value="BANK">Bank Only</option>
              </select>
            </div>

            <div className="flex flex-col justify-end">
              <button
                type="submit"
                disabled={loading}
                className="flex items-center justify-center gap-2 rounded-xl bg-[#172554] px-5 py-3 text-sm font-bold text-white shadow-md transition hover:bg-[#243e70] disabled:opacity-60"
              >
                {loading ? (
                  <RefreshCw className="animate-spin" size={18} />
                ) : (
                  <Download size={18} />
                )}

                {loading ? "Generating..." : "Generate Report"}
              </button>
            </div>

            <div className="md:col-span-2 xl:col-span-5">
              <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
                <input
                  type="checkbox"
                  checked={filters.includeInactive}
                  onChange={(e) =>
                    updateFilter("includeInactive", e.target.checked)
                  }
                  className="h-4 w-4 accent-blue-700"
                />
                Include inactive accounts
              </label>
            </div>

          </form>
        </section>

        {/* ERROR */}

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-700">
            {error}
          </div>
        )}

        {/* FINANCIAL OVERVIEW */}

        {report && (
          <>
            <section>
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    Financial Overview
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Summary of all financial activities in the selected period.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">

                {summaryDefinitions.map((item) => {
                  const Icon = item.icon;

                  return (
                    <div
                      key={item.key}
                      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-slate-500">
                          {item.label}
                        </span>

                        <div className={`rounded-xl p-3 ${item.bg} ${item.color}`}>
                          <Icon size={20} />
                        </div>
                      </div>

                      <p className={`mt-5 break-all text-2xl font-bold tracking-tight ${item.color}`}>
                        {money(report.summary[item.key])}
                      </p>
                    </div>
                  );
                })}

              </div>

              {/* CLOSING BALANCE HERO */}

              <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">

                <div className="rounded-2xl bg-gradient-to-r from-[#172554] to-[#28477c] p-6 text-white shadow-lg lg:col-span-2">
                  <p className="text-sm font-medium text-blue-200">
                    Total Closing Balance
                  </p>

                  <p className="mt-3 break-all text-3xl font-bold md:text-4xl">
                    {money(report.summary.closingBalance)}
                  </p>

                  <p className="mt-3 text-xs text-blue-100/80">
                    Based on selected accounts and reporting period.
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <p className="text-sm font-semibold text-slate-500">
                    Active Account Balance
                  </p>

                  <p className="mt-3 break-all text-2xl font-bold text-indigo-800">
                    {money(report.summary.totalActiveClosingBalance)}
                  </p>

                  <div className="mt-4 flex justify-between text-xs text-slate-500">
                    <span>Cash</span>
                    <span className="font-semibold text-slate-800">
                      {money(report.summary.totalActiveCashClosingBalance)}
                    </span>
                  </div>

                  <div className="mt-2 flex justify-between text-xs text-slate-500">
                    <span>Bank</span>
                    <span className="font-semibold text-slate-800">
                      {money(report.summary.totalActiveBankClosingBalance)}
                    </span>
                  </div>
                </div>

              </div>
            </section>

            {/* ACCOUNT SUMMARY */}

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

              <div className="border-b border-slate-100 p-5 md:p-6">
                <h2 className="text-lg font-bold text-slate-900">
                  Account-wise Summary
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Opening, received, payment, transfer and closing balances.
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[1100px] text-left text-sm">

                  <thead className="bg-[#172554] text-white">
                    <tr>
                      {[
                        "Account",
                        "Type",
                        "Status",
                        "Opening",
                        "Received",
                        "Payment",
                        "Transfer In",
                        "Transfer Out",
                        "Closing",
                      ].map((heading) => (
                        <th key={heading} className="px-4 py-4 font-semibold">
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">

                    {report.accounts.map((account) => (
                      <tr key={account.id} className="hover:bg-slate-50">

                        <td className="px-4 py-4 font-semibold text-slate-800">
                          {account.name}

                          {!account.openingBalanceVerified && (
                            <span className="ml-2 rounded-full bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-700">
                              Unverified
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-4 text-slate-600">
                          {account.accountType}
                        </td>

                        <td className="px-4 py-4">
                          <span className={`rounded-full px-2 py-1 text-xs font-semibold ${
                            account.isActive
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-500"
                          }`}>
                            {account.isActive ? "Active" : "Inactive"}
                          </span>
                        </td>

                        <td className="px-4 py-4 whitespace-nowrap">
                          {money(account.openingBalanceAtPeriodStart)}
                        </td>

                        <td className="px-4 py-4 whitespace-nowrap font-semibold text-emerald-700">
                          {money(account.totalReceived)}
                        </td>

                        <td className="px-4 py-4 whitespace-nowrap font-semibold text-rose-700">
                          {money(account.totalPayment)}
                        </td>

                        <td className="px-4 py-4 whitespace-nowrap text-blue-700">
                          {money(account.transferIn)}
                        </td>

                        <td className="px-4 py-4 whitespace-nowrap text-orange-700">
                          {money(account.transferOut)}
                        </td>

                        <td className="px-4 py-4 whitespace-nowrap font-bold text-slate-900">
                          {money(account.closingBalance)}
                        </td>

                      </tr>
                    ))}

                    {report.accounts.length === 0 && (
                      <tr>
                        <td colSpan={9} className="p-8 text-center text-slate-500">
                          No accounts found for this period.
                        </td>
                      </tr>
                    )}

                  </tbody>
                </table>
              </div>
            </section>

            {/* DETAILED LEDGER */}

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

              <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 md:flex-row md:items-center md:p-6">

                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Detailed Transaction Ledger
                  </h2>

                  <p className="mt-1 text-sm text-slate-500">
                    Individual financial transactions and running balances.
                  </p>
                </div>

                <div className="rounded-full bg-blue-50 px-4 py-2 text-xs font-bold text-blue-800">
                  {report.summary.ledgerRowCount} Ledger Entries
                </div>

              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[1200px] text-left text-sm">

                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      {[
                        "Date",
                        "Account",
                        "Type",
                        "Particular",
                        "Narration / Reference",
                        "Received",
                        "Payment",
                        "Transfer In",
                        "Transfer Out",
                        "Balance",
                      ].map((heading) => (
                        <th key={heading} className="whitespace-nowrap px-4 py-4 font-semibold">
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">

                    {report.ledgerPreview.map((entry) => (
                      <tr key={entry.id} className="hover:bg-slate-50">

                        <td className="whitespace-nowrap px-4 py-4 text-slate-600">
                          {dateLabel(entry.date)}
                        </td>

                        <td className="px-4 py-4 font-semibold text-slate-800">
                          {entry.accountName}
                        </td>

                        <td className="px-4 py-4">
                          <span className={`rounded-full px-2 py-1 text-xs font-bold ${
                            entry.type === "RECEIVED"
                              ? "bg-emerald-50 text-emerald-700"
                              : entry.type === "PAYMENT"
                              ? "bg-rose-50 text-rose-700"
                              : entry.type === "TRANSFER_IN"
                              ? "bg-blue-50 text-blue-700"
                              : entry.type === "TRANSFER_OUT"
                              ? "bg-orange-50 text-orange-700"
                              : "bg-indigo-50 text-indigo-700"
                          }`}>
                            {entry.type.replaceAll("_", " ")}
                          </span>
                        </td>

                        <td className="px-4 py-4 text-slate-700">
                          {entry.description}
                        </td>

                        <td className="px-4 py-4 text-slate-500">
                          {[
                            entry.narration,
                            entry.reference,
                          ].filter(Boolean).join(" / ") || "-"}
                        </td>

                        <td className="whitespace-nowrap px-4 py-4 text-emerald-700">
                          {Number(entry.received) > 0 ? money(entry.received) : "-"}
                        </td>

                        <td className="whitespace-nowrap px-4 py-4 text-rose-700">
                          {Number(entry.payment) > 0 ? money(entry.payment) : "-"}
                        </td>

                        <td className="whitespace-nowrap px-4 py-4 text-blue-700">
                          {Number(entry.transferIn) > 0 ? money(entry.transferIn) : "-"}
                        </td>

                        <td className="whitespace-nowrap px-4 py-4 text-orange-700">
                          {Number(entry.transferOut) > 0 ? money(entry.transferOut) : "-"}
                        </td>

                        <td className="whitespace-nowrap px-4 py-4 font-bold text-slate-900">
                          {money(entry.balance)}
                        </td>

                      </tr>
                    ))}

                    {report.ledgerPreview.length === 0 && (
                      <tr>
                        <td colSpan={10} className="p-10 text-center text-slate-500">
                          No transactions found for the selected period.
                        </td>
                      </tr>
                    )}

                  </tbody>
                </table>
              </div>

              {report.hasMore && (
                <div className="border-t border-slate-100 bg-blue-50/50 p-4 text-center text-sm text-blue-800">
                  Showing the first {report.previewLimit} ledger entries.
                  Download the Excel or PDF report to access the complete ledger.
                </div>
              )}

            </section>

            {/* REPORT FOOTER */}

            <div className="flex flex-col justify-between gap-2 pb-6 text-xs text-slate-400 md:flex-row">
              <span>XO CASHBOOK · Financial Reporting System</span>

              <span>
                Transactions: {report.summary.transactionCount}
                {" · "}
                Transfers: {report.summary.transferCount}
                {" · "}
                Accounts: {report.summary.accountCount}
              </span>
            </div>

          </>
        )}

      </div>
    </main>
  );
}
