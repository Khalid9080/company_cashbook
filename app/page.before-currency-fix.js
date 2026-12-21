"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import DatePicker from "../components/ui/DatePicker";

import {
  Wallet,
  Landmark,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  ArrowRight,
  CalendarDays,
  RefreshCw,
  ChartNoAxesCombined,
  Search,
  AlertCircle,
  Repeat2,
} from "lucide-react";

// ======================================================
// HELPERS
// ======================================================

function money(value) {
  if (value === null || value === undefined) return "â€”";

  const match = String(value).match(
    /^(-?)(\d+)(?:\.(\d{1,2}))?$/
  );

  if (!match) return "â€”";

  const whole = BigInt(match[2]).toLocaleString("en-BD");

  return `${match[1]}à§³${whole}.${(
    match[3] || ""
  ).padEnd(2, "0")}`;
}

function num(value) {
  const number = Number(value);

  return Number.isFinite(number) ? number : 0;
}

function dateLabel(value) {
  if (!value) return "â€”";

  const [year, month, day] = value.split("-");

  return `${day}/${month}/${year}`;
}

function monthLabel(value) {
  if (!value) return "";

  const [year, month] = value.split("-").map(Number);

  return new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

function typeLabel(value) {
  if (value === "CASH") return "Cash";
  if (value === "BANK") return "Bank";

  return value || "";
}

// ======================================================
// SHARED COMPONENTS
// ======================================================

function Panel({ title, subtitle, action, children }) {
  return (
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            {title}
          </h2>

          {subtitle && (
            <p className="mt-1 text-xs text-slate-500">
              {subtitle}
            </p>
          )}
        </div>

        {action}
      </div>

      {children}
    </section>
  );
}

function Empty({ message = "No records found." }) {
  return (
    <div className="px-4 py-8 text-center text-xs text-slate-400">
      {message}
    </div>
  );
}

function Metric({ title, amount, icon: Icon, color }) {
  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${color}`}
        >
          <Icon size={19} />
        </div>

        <p className="text-xs font-semibold text-slate-500">
          {title}
        </p>
      </div>

      <p className="mt-3 break-all text-xl font-extrabold tracking-tight text-slate-900">
        {money(amount)}
      </p>
    </div>
  );
}

// ======================================================
// CASH & BANK SUMMARY
// ======================================================

function AccountBreakdown({ breakdown }) {
  const rows = [
    {
      name: "Cash",
      icon: Wallet,
      data: breakdown?.cash,
      color: "bg-emerald-50 text-emerald-600",
    },
    {
      name: "Bank",
      icon: Landmark,
      data: breakdown?.bank,
      color: "bg-blue-50 text-blue-600",
    },
  ];

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[580px] text-left">
        <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-4 py-3">Account</th>

            <th className="px-4 py-3 text-right">
              Received
            </th>

            <th className="px-4 py-3 text-right">
              Payment
            </th>

            <th className="px-4 py-3 text-right">
              Transfer In
            </th>

            <th className="px-4 py-3 text-right">
              Transfer Out
            </th>
          </tr>
        </thead>

        <tbody>
          {rows.map((row) => {
            const Icon = row.icon;

            return (
              <tr
                key={row.name}
                className="border-t border-slate-100"
              >
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <div className={`rounded-lg p-2 ${row.color}`}>
                      <Icon size={15} />
                    </div>

                    <span className="text-xs font-bold text-slate-700">
                      {row.name}
                    </span>
                  </div>
                </td>

                <td className="whitespace-nowrap px-4 py-3 text-right text-xs font-bold text-emerald-600">
                  {money(row.data?.totalReceived)}
                </td>

                <td className="whitespace-nowrap px-4 py-3 text-right text-xs font-bold text-rose-600">
                  {money(row.data?.totalPayment)}
                </td>

                <td className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold text-blue-600">
                  {money(row.data?.transferIn)}
                </td>

                <td className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold text-orange-600">
                  {money(row.data?.transferOut)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ======================================================
// TRANSACTION TYPE BADGE
// ======================================================

function ActivityBadge({ type }) {
  const styles = {
    RECEIVED: "bg-emerald-50 text-emerald-700",
    PAYMENT: "bg-rose-50 text-rose-700",
    TRANSFER: "bg-blue-50 text-blue-700",
  };

  return (
    <span
      className={`inline-flex rounded-md px-2 py-1 text-[10px] font-bold ${styles[type] || "bg-slate-100 text-slate-600"}`}
    >
      {type}
    </span>
  );
}

// ======================================================
// DETAILED CASH & BANK ACTIVITY
// ======================================================

function DayActivity({ data }) {
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  const activities = data?.activities || [];

  const query = search.trim().toLowerCase();

  const rows = activities.filter((item) => {
    const matchesType =
      filter === "ALL" || item.type === filter;

    const text = [
      item.particularName,
      item.accountName,
      item.from,
      item.to,
      item.narration,
      item.reference,
      item.transferDirection,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return matchesType && text.includes(query);
  });

  const filters = [
    {
      value: "ALL",
      label: `All (${activities.length})`,
    },
    {
      value: "RECEIVED",
      label: `Received (${data?.received?.length || 0})`,
    },
    {
      value: "PAYMENT",
      label: `Payment (${data?.payments?.length || 0})`,
    },
    {
      value: "TRANSFER",
      label: `Transfer (${data?.transfers?.length || 0})`,
    },
  ];

  return (
    <div>
      <AccountBreakdown breakdown={data?.breakdown} />

      <div className="border-t border-slate-200 px-4 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {filters.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={filter === item.value}
                onClick={() => setFilter(item.value)}
                className={`rounded-lg px-3 py-2 text-[11px] font-bold transition ${
                  filter === item.value
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-60">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search activity..."
              aria-label="Search activity"
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs outline-none focus:border-indigo-500"
            />
          </div>
        </div>
      </div>

      {rows.length === 0 ? (
        <Empty message="No matching activity on this date." />
      ) : (
        <div className="max-h-[360px] overflow-auto">
          <table className="w-full min-w-[850px] text-left">
            <thead className="sticky top-0 z-10 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">From</th>
                <th className="px-4 py-3">To</th>

                <th className="px-4 py-3">
                  Account / Direction
                </th>

                <th className="px-4 py-3">Narration</th>

                <th className="px-4 py-3 text-right">
                  Amount
                </th>
              </tr>
            </thead>

            <tbody>
              {rows.map((item) => (
                <tr
                  key={`${item.type}-${item.id}`}
                  className="border-t border-slate-100 transition hover:bg-slate-50"
                >
                  <td className="px-4 py-3.5">
                    <ActivityBadge type={item.type} />
                  </td>

                  <td className="text-xs font-semibold text-slate-700">
                    <div className="flex items-center gap-2 px-4 py-3.5">
                      {item.from}

                      <ArrowRight
                        size={12}
                        className="shrink-0 text-slate-300"
                      />
                    </div>
                  </td>

                  <td className="px-4 py-3.5 text-xs font-semibold text-slate-700">
                    {item.to}
                  </td>

                  <td className="px-4 py-3.5">
                    {item.type === "TRANSFER" ? (
                      <span className="whitespace-nowrap rounded-md bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-600">
                        {typeLabel(item.fromAccountType)}
                        {" â†’ "}
                        {typeLabel(item.toAccountType)}
                      </span>
                    ) : (
                      <>
                        <p className="text-xs font-medium text-slate-600">
                          {item.accountName}
                        </p>

                        <p className="mt-1 text-[10px] text-slate-400">
                          {typeLabel(item.accountType)}
                        </p>
                      </>
                    )}
                  </td>

                  <td className="max-w-[220px] break-words px-4 py-3.5 text-xs text-slate-500">
                    {item.narration || "â€”"}

                    {item.reference && (
                      <p className="mt-1 text-[10px] text-slate-400">
                        Ref: {item.reference}
                      </p>
                    )}
                  </td>

                  <td
                    className={`whitespace-nowrap px-4 py-3.5 text-right text-xs font-extrabold ${
                      item.type === "RECEIVED"
                        ? "text-emerald-600"
                        : item.type === "PAYMENT"
                          ? "text-rose-600"
                          : "text-blue-600"
                    }`}
                  >
                    {money(item.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap justify-between gap-3 border-t border-slate-100 bg-slate-50 px-4 py-3 text-xs text-slate-500">
        <span>
          Showing {rows.length} of {activities.length} entries
        </span>

        <span>
          Net Cash Flow:{" "}
          <strong className="text-slate-800">
            {money(data?.netCashFlow)}
          </strong>
        </span>
      </div>
    </div>
  );
}

// ======================================================
// MONTHLY DAILY CASH FLOW CHART
// ======================================================

function DailyChart({ rows, selectedDate, onSelectDate }) {
  const maximum = Math.max(
    1,
    ...rows.map((row) =>
      Math.max(
        num(row.totalReceived),
        num(row.totalPayment)
      )
    )
  );

  const selected = rows.find(
    (row) => row.date === selectedDate
  );

  return (
    <div className="p-4 sm:p-5">
      <div className="mb-4 flex items-center gap-4 text-xs text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
          Received
        </span>

        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
          Payment
        </span>
      </div>

      <div className="overflow-x-auto">
        <div className="flex h-44 min-w-[500px] gap-1">
          {rows.map((row) => {
            const received =
              (num(row.totalReceived) / maximum) * 100;

            const payment =
              (num(row.totalPayment) / maximum) * 100;

            const active = row.date === selectedDate;

            return (
              <button
                key={row.date}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectDate(row.date)}
                title={`${dateLabel(row.date)} | Received: ${money(row.totalReceived)} | Payment: ${money(row.totalPayment)}`}
                className={`flex min-w-0 flex-1 flex-col items-center rounded-lg px-0.5 transition hover:bg-slate-100 ${
                  active ? "bg-indigo-50" : ""
                }`}
              >
                <div className="flex h-full w-full items-end justify-center gap-0.5 border-b border-slate-200">
                  <span
                    className="w-[42%] rounded-t-sm bg-emerald-500"
                    style={{
                      height: `${received}%`,
                      minHeight: received > 0 ? "2px" : "0",
                    }}
                  />

                  <span
                    className="w-[42%] rounded-t-sm bg-rose-500"
                    style={{
                      height: `${payment}%`,
                      minHeight: payment > 0 ? "2px" : "0",
                    }}
                  />
                </div>

                <span
                  className={`py-2 text-[9px] ${
                    active
                      ? "font-bold text-indigo-600"
                      : "text-slate-400"
                  }`}
                >
                  {Number(row.date.slice(-2))}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {selected && (
        <div className="mt-4 flex flex-wrap justify-between gap-3 rounded-xl bg-slate-50 p-3">
          {[
            {
              title: "Date",
              value: dateLabel(selected.date),
              color: "text-indigo-600",
            },
            {
              title: "Received",
              value: money(selected.totalReceived),
              color: "text-emerald-600",
            },
            {
              title: "Payment",
              value: money(selected.totalPayment),
              color: "text-rose-600",
            },
            {
              title: "Net Flow",
              value: money(selected.netCashFlow),
              color: "text-slate-900",
            },
          ].map((item) => (
            <div key={item.title}>
              <p className="text-[10px] text-slate-500">
                {item.title}
              </p>

              <p className={`mt-1 text-xs font-bold ${item.color}`}>
                {item.value}
              </p>
            </div>
          ))}
        </div>
      )}

      <details className="mt-4 border-t border-slate-100 pt-3">
        <summary className="cursor-pointer text-xs font-semibold text-indigo-600">
          View all daily amounts
        </summary>

        <div className="mt-3 max-h-64 overflow-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-slate-50 text-[10px] text-slate-500">
              <tr>
                <th className="px-3 py-2">Date</th>

                <th className="px-3 py-2 text-right">
                  Received
                </th>

                <th className="px-3 py-2 text-right">
                  Payment
                </th>
              </tr>
            </thead>

            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.date}
                  className={`border-b border-slate-100 ${
                    row.date === selectedDate
                      ? "bg-indigo-50"
                      : ""
                  }`}
                >
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      onClick={() => onSelectDate(row.date)}
                      className="font-semibold text-indigo-600"
                    >
                      {dateLabel(row.date)}
                    </button>
                  </td>

                  <td className="px-3 py-2 text-right text-emerald-600">
                    {money(row.totalReceived)}
                  </td>

                  <td className="px-3 py-2 text-right text-rose-600">
                    {money(row.totalPayment)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

// ======================================================
// EXPENSES BY PARTICULAR
// ======================================================

function ExpenseList({ rows = [], total }) {
  return (
    <div className="p-4">
      <div className="mb-4 flex items-center justify-between gap-3 rounded-xl bg-rose-50 p-3">
        <span className="text-xs font-semibold text-rose-700">
          Total Payment
        </span>

        <strong className="text-sm text-rose-700">
          {money(total)}
        </strong>
      </div>

      {rows.length === 0 ? (
        <Empty message="No payments recorded." />
      ) : (
        <div className="max-h-[260px] space-y-4 overflow-y-auto pr-1">
          {rows.map((item) => {
            const percentage =
              num(total) > 0
                ? (num(item.totalAmount) / num(total)) * 100
                : 0;

            return (
              <div key={item.particularId}>
                <div className="mb-2 flex justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-700">
                      {item.name}
                    </p>

                    <p className="mt-1 text-[10px] text-slate-400">
                      {item.transactionCount} entries
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="text-xs font-bold text-slate-800">
                      {money(item.totalAmount)}
                    </p>

                    <p className="mt-1 text-[10px] text-slate-400">
                      {percentage.toFixed(1)}%
                    </p>
                  </div>
                </div>

                <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-rose-400"
                    style={{
                      width: `${Math.min(100, percentage)}%`,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ======================================================
// COLLECTION PERFORMANCE
// ======================================================

function CollectionPerformance({ data }) {
  const [filter, setFilter] = useState("topFive");
  const [search, setSearch] = useState("");

  const sourceRows = data?.[filter] || [];
  const query = search.trim().toLowerCase();

  const rows = sourceRows.filter((item) =>
    String(item.name || "").toLowerCase().includes(query)
  );

  const receivedCount =
    data?.receivedCount ?? data?.allReceived?.length ?? 0;

  const zeroCount = data?.zeroReceivedCount ?? 0;
  const highest = data?.highest || null;

  const filters = [
    { value: "topFive", label: "Top 5" },
    { value: "bottomFive", label: "Lowest 5" },
    {
      value: "zeroReceived",
      label: `No Collection (${zeroCount})`,
    },
    {
      value: "allReceived",
      label: `Received (${receivedCount})`,
    },
  ];

  const emptyMessage = {
    topFive: "No collections recorded for this month.",
    bottomFive: "No collection records available.",
    zeroReceived: "All active particulars have received money this month.",
    allReceived: "No received transactions found for this month.",
  };

  return (
    <div className="space-y-4 p-4">

      {/* COLLECTION SUMMARY */}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">

        <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
            Received
          </p>

          <p className="mt-1 text-xl font-extrabold text-emerald-800">
            {receivedCount}
          </p>

          <p className="mt-0.5 text-[10px] text-emerald-700/80">
            Particulars paid
          </p>
        </div>

        <div className="rounded-xl border border-rose-100 bg-rose-50/70 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-rose-700">
            No Collection
          </p>

          <p className="mt-1 text-xl font-extrabold text-rose-800">
            {zeroCount}
          </p>

          <p className="mt-0.5 text-[10px] text-rose-700/80">
            No payment received
          </p>
        </div>

        <div className="col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:col-span-1">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
            Highest Collection
          </p>

          {highest ? (
            <>
              <p
                className="mt-1 truncate text-xs font-bold text-slate-800"
                title={highest.name}
              >
                {highest.name}
              </p>

              <p className="mt-1 text-sm font-extrabold text-emerald-700">
                {money(highest.totalAmount ?? highest.totalReceived)}
              </p>
            </>
          ) : (
            <p className="mt-2 text-xs text-slate-400">
              No collection yet
            </p>
          )}
        </div>

      </div>

      {/* FILTERS */}

      <div className="flex flex-wrap gap-1.5">
        {filters.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => {
              setFilter(item.value);
              setSearch("");
            }}
            aria-pressed={filter === item.value}
            className={`rounded-lg px-2.5 py-2 text-[10px] font-bold transition ${
              filter === item.value
                ? "bg-slate-900 text-white shadow-sm"
                : "bg-slate-100 text-slate-500 hover:bg-slate-200"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* SEARCH */}

      <div className="relative">
        <Search
          size={14}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
        />

        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search customer / particular..."
          aria-label="Search collection performance"
          className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs outline-none transition focus:border-indigo-500 focus:bg-white"
        />
      </div>

      {/* COLLECTION TABLE */}

      <div className="overflow-hidden rounded-xl border border-slate-100">

        <div className="grid grid-cols-[minmax(0,1fr)_58px_105px] gap-2 bg-slate-50 px-3 py-2.5 text-[9px] font-bold uppercase tracking-wide text-slate-400">
          <span>Customer / Particular</span>
          <span className="text-center">Entries</span>
          <span className="text-right">Collection</span>
        </div>

        <div className="max-h-[300px] overflow-y-auto">
          {rows.length === 0 ? (
            <Empty
              message={
                emptyMessage[filter] ||
                "No matching records found."
              }
            />
          ) : (
            rows.map((item, index) => {
              const amount =
                item.totalAmount ??
                item.totalReceived ??
                "0.00";

              const hasCollection = num(amount) > 0;
              const isZeroList = filter === "zeroReceived";

              return (
                <div
                  key={item.particularId || item.name}
                  className="grid grid-cols-[minmax(0,1fr)_58px_105px] items-center gap-2 border-t border-slate-100 px-3 py-3 transition hover:bg-slate-50"
                >
                  <div className="flex min-w-0 items-start gap-2">
                    <span
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[9px] font-extrabold ${
                        isZeroList
                          ? "bg-rose-50 text-rose-600"
                          : filter === "topFive"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {isZeroList ? "â€”" : index + 1}
                    </span>

                    <div className="min-w-0">
                      <p className="break-words text-[11px] font-semibold leading-5 text-slate-700">
                        {item.name}
                      </p>

                      {isZeroList && (
                        <p className="mt-0.5 text-[9px] font-medium text-rose-500">
                          No collection this month
                        </p>
                      )}
                    </div>
                  </div>

                  <span className="text-center text-[10px] font-medium tabular-nums text-slate-500">
                    {item.transactionCount ?? 0}
                  </span>

                  <span
                    className={`whitespace-nowrap text-right text-[11px] font-extrabold tabular-nums ${
                      hasCollection
                        ? "text-emerald-700"
                        : "text-slate-400"
                    }`}
                  >
                    {money(amount)}
                  </span>
                </div>
              );
            })
          )}
        </div>

      </div>

      <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
        <span>
          Showing {rows.length} of {sourceRows.length} particulars
        </span>

        <span>
          {data?.totalParticulars ?? "â€”"} total active particulars
        </span>
      </div>

    </div>
  );
}


// ======================================================
// BRAND COLLECTION
// ======================================================

function BrandCollection({ data, title = "Brand Collection", subtitle }) {
  const brands = [...(data?.brands || [])].sort((a, b) => {
    const order = { xo: 0, kieslect: 1 };
    return (
      (order[String(a.brandName || "").toLowerCase()] ?? 2) -
        (order[String(b.brandName || "").toLowerCase()] ?? 2) ||
      String(a.brandName || "").localeCompare(String(b.brandName || ""))
    );
  });

  function brandStyle(name) {
    const key = String(name || "").toLowerCase();

    if (key === "xo") {
      return {
        badge: "bg-rose-100 text-rose-700 border-rose-200",
        amount: "text-rose-700",
        dot: "bg-rose-500",
      };
    }

    if (key === "kieslect") {
      return {
        badge: "bg-blue-950 text-white border-blue-900",
        amount: "text-blue-900",
        dot: "bg-blue-900",
      };
    }

    return {
      badge: "bg-slate-100 text-slate-700 border-slate-200",
      amount: "text-slate-800",
      dot: "bg-slate-500",
    };
  }

  return (
    <Panel title={title} subtitle={subtitle}>
      <div className="space-y-3 p-4">
        {brands.length === 0 ? (
          <Empty message="No brand collection recorded for this period." />
        ) : (
          brands.map((brand) => {
            const style = brandStyle(brand.brandName);

            return (
              <div
                key={brand.brandId || brand.brandName}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-white px-3 py-3"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${style.dot}`} />
                  <div className="min-w-0">
                    <span className={`inline-flex rounded-md border px-2 py-1 text-[10px] font-extrabold tracking-wide ${style.badge}`}>
                      {brand.brandName}
                    </span>
                    <p className="mt-1 text-[10px] text-slate-400">
                      {brand.transactionCount || 0} received entries
                    </p>
                  </div>
                </div>

                <strong className={`shrink-0 text-sm font-extrabold tabular-nums ${style.amount}`}>
                  {money(brand.totalReceived)}
                </strong>
              </div>
            );
          })
        )}

        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-bold text-slate-700">
              Combined Collection
            </span>
            <strong className="text-base font-extrabold text-slate-900 tabular-nums">
              {money(data?.combinedTotal ?? "0.00")}
            </strong>
          </div>
          <p className="mt-1 text-[10px] text-slate-500">
            {data?.totalTransactions ?? 0} received transactions
          </p>
        </div>
      </div>
    </Panel>
  );
}

// ======================================================
// EXPENSE HEAD ANALYSIS
// ======================================================

function ExpenseHeadAnalysis({ data }) {
  const heads = data?.heads || [];
  const total = data?.totalPayment ?? "0.00";

  return (
    <Panel
      title="Expense Head Analysis"
      subtitle="Payments grouped by expense head"
    >
      <div className="space-y-3 p-4">
        <div className="flex items-center justify-between rounded-xl bg-rose-50 px-3 py-3">
          <span className="text-xs font-semibold text-rose-700">
            Total Payment
          </span>
          <strong className="text-sm font-extrabold text-rose-700">
            {money(total)}
          </strong>
        </div>

        {heads.length === 0 ? (
          <Empty message="No expense head payments recorded." />
        ) : (
          <div className="max-h-[300px] space-y-3 overflow-y-auto pr-1">
            {heads.map((head) => {
              const percentage =
                num(total) > 0
                  ? (num(head.totalPayment) / num(total)) * 100
                  : 0;

              return (
                <div key={head.expenseHeadId || head.expenseHeadName}>
                  <div className="mb-1.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words text-xs font-semibold text-slate-700">
                        {head.expenseHeadName}
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-400">
                        {head.transactionCount || 0} payment entries
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xs font-bold text-rose-700">
                        {money(head.totalPayment)}
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-400">
                        {percentage.toFixed(1)}%
                      </p>
                    </div>
                  </div>

                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-rose-400"
                      style={{ width: `${Math.min(100, percentage)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p className="text-[10px] text-slate-400">
          {data?.totalExpenseHeads ?? heads.length} expense heads with payments
        </p>
      </div>
    </Panel>
  );
}

// ======================================================
// ACCOUNT BALANCES
// ======================================================

function AccountBalances({ accounts = [] }) {
  const cashAccounts = accounts.filter((item) => item.accountType === "CASH");
  const bankAccounts = accounts.filter((item) => item.accountType === "BANK");

  function AccountRow({ account }) {
    const positive = num(account.closingBalance) >= 0;

    return (
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-3 last:border-b-0">
        <div className="min-w-0">
          <p className="break-words text-xs font-semibold text-slate-700">
            {account.name}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-500">
              {typeLabel(account.accountType)}
            </span>
            <span className={`rounded-md px-1.5 py-0.5 text-[9px] font-bold ${
              account.verificationStatus === "VERIFIED"
                ? "bg-emerald-50 text-emerald-700"
                : "bg-amber-50 text-amber-700"
            }`}>
              {account.verificationStatus || "UNVERIFIED"}
            </span>
          </div>
        </div>

        <strong className={`shrink-0 text-xs font-extrabold tabular-nums ${
          positive ? "text-slate-800" : "text-rose-600"
        }`}>
          {money(account.closingBalance)}
        </strong>
      </div>
    );
  }

  return (
    <Panel
      title="Account-wise Closing Balance"
      subtitle="Active accounts · as of selected date"
      action={
        <Link href="/accounts" className="text-[11px] font-semibold text-indigo-600 hover:underline">
          View accounts
        </Link>
      }
    >
      <div className="space-y-4 p-4">
        {accounts.length === 0 ? (
          <Empty message="No active account balances available." />
        ) : (
          <>
            <div>
              <p className="mb-1 text-[10px] font-extrabold uppercase tracking-wide text-emerald-700">
                Cash Accounts ({cashAccounts.length})
              </p>
              {cashAccounts.length ? (
                cashAccounts.map((account) => (
                  <AccountRow key={account.id} account={account} />
                ))
              ) : (
                <p className="py-2 text-xs text-slate-400">No active cash accounts.</p>
              )}
            </div>

            <div>
              <p className="mb-1 text-[10px] font-extrabold uppercase tracking-wide text-blue-700">
                Bank Accounts ({bankAccounts.length})
              </p>
              {bankAccounts.length ? (
                bankAccounts.map((account) => (
                  <AccountRow key={account.id} account={account} />
                ))
              ) : (
                <p className="py-2 text-xs text-slate-400">No active bank accounts.</p>
              )}
            </div>
          </>
        )}
      </div>
    </Panel>
  );
}

// ======================================================
// QUICK ACCESS
// ======================================================

const shortcuts = [
  { name: "Accounts", href: "/accounts", icon: Wallet },
  {
    name: "Transactions",
    href: "/transactions",
    icon: ArrowLeftRight,
  },
  { name: "Transfers", href: "/transfers", icon: Repeat2 },
  {
    name: "Calendar",
    href: "/calendar",
    icon: CalendarDays,
  },
];

// ======================================================
// DASHBOARD PAGE
// ======================================================

export default function Home() {
  const [date, setDate] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [result, setResult] = useState(null);

  const requestKey = `${date}:${refreshKey}`;

  useEffect(() => {
    const controller = new AbortController();

    async function loadDashboard() {
      try {
        const url = date
          ? `/api/analytics/dashboard?date=${encodeURIComponent(date)}`
          : "/api/analytics/dashboard";

        const response = await fetch(url, {
          cache: "no-store",
          signal: controller.signal,
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(
            data.message || "Unable to load dashboard."
          );
        }

        if (!controller.signal.aborted) {
          setResult({
            requestKey,
            data,
            error: "",
          });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult({
            requestKey,
            data: null,
            error: error.message || "Dashboard loading failed.",
          });
        }
      }
    }

    loadDashboard();

    return () => controller.abort();
  }, [date, requestKey]);

  const loading = result?.requestKey !== requestKey;

  const data = loading ? null : result?.data;

  const error = loading ? "" : result?.error;

  const selectedDate =
    date || result?.data?.selectedDate || "";

  const day = data?.dayOverview;
  const monthly = data?.monthlyOverview;
  const balance = data?.currentBalance;

  const isToday = data?.selectedDate === data?.today;

  const dayTitle = isToday ? "Today's" : "Selected Day";

  function goToday() {
    setDate("");
    setRefreshKey((previous) => previous + 1);
  }

  return (
    <div className="space-y-5">

      {/* PREMIUM FINANCIAL OVERVIEW */}

      <section className="relative rounded-[24px] border border-blue-950 bg-gradient-to-br from-[#071329] via-[#102449] to-[#172554] px-6 py-7 text-white shadow-lg sm:px-8 sm:py-9">

        <div className="pointer-events-none absolute bottom-0 right-0 h-40 w-40 rounded-full bg-blue-500/10 blur-3xl" />

        <div className="relative flex flex-wrap items-start justify-between gap-6">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/10">
              <ChartNoAxesCombined size={23} />
            </div>

            <div>
              <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
                Financial Overview
              </h1>

              <p className="mt-1 text-xs font-medium text-blue-200">
                {dateLabel(selectedDate)}
              </p>
            </div>
          </div>

          {/* GLOBAL CALENDAR FILTER */}

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="min-w-[165px] flex-1 rounded-xl bg-white text-slate-900 sm:w-[190px]">
              <DatePicker
                value={selectedDate}
                onChange={(value) => setDate(value || "")}
                className="h-10 rounded-xl border border-transparent bg-white px-3 text-sm font-semibold text-slate-800"
              />
            </div>

            <button
              type="button"
              onClick={goToday}
              className="h-10 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-bold text-white transition hover:bg-white/20"
            >
              Today
            </button>

            <button
              type="button"
              onClick={() =>
                setRefreshKey((previous) => previous + 1)
              }
              disabled={loading}
              aria-label="Refresh dashboard"
              title="Refresh dashboard"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/10 transition hover:bg-white/20 disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={loading ? "animate-spin" : ""}
              />
            </button>
          </div>
        </div>

        {/* BALANCE SUMMARY */}

        <div className="relative mt-8 flex flex-wrap items-end justify-between gap-7">
          <div className="min-w-0">
            <p className="text-xs font-medium text-blue-200">
              Total Available Balance
            </p>

            <p className="mt-2 break-all text-3xl font-extrabold tracking-tight sm:text-4xl">
              {money(balance?.totalBalance)}
            </p>

            <p className="mt-2 text-[11px] text-blue-200">
              Active Cash & Bank Accounts Â· As of{" "}
              {dateLabel(balance?.asOf)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <div className="rounded-xl border border-white/10 bg-white/5 px-5 py-3">
              <p className="text-[11px] text-blue-200">
                Active Accounts
              </p>

              <p className="mt-1 text-2xl font-bold">
                {balance?.activeAccountCount ?? "â€”"}
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/5 px-5 py-3">
              <p className="text-[11px] text-blue-200">
                {dayTitle} Net Flow
              </p>

              <p className="mt-1 text-lg font-bold">
                {money(day?.netCashFlow)}
              </p>
            </div>
          </div>
        </div>

      </section>

      {/* LOADING STATE */}

      {loading && (
        <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white">
          <RefreshCw
            size={23}
            className="animate-spin text-indigo-600"
          />

          <p className="text-xs font-medium text-slate-500">
            Updating financial overview...
          </p>
        </div>
      )}

      {/* ERROR STATE */}

      {error && (
        <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-600">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {/* MAIN CONTENT */}

      {data && (
        <>

          {/* FINANCIAL CARDS */}

          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric
              title={`${dayTitle} Received`}
              amount={day?.totalReceived}
              icon={ArrowDownLeft}
              color="bg-emerald-50 text-emerald-600"
            />

            <Metric
              title={`${dayTitle} Payment`}
              amount={day?.totalPayment}
              icon={ArrowUpRight}
              color="bg-rose-50 text-rose-600"
            />

            <Metric
              title="Cash Balance"
              amount={balance?.cashBalance}
              icon={Wallet}
              color="bg-blue-50 text-blue-600"
            />

            <Metric
              title="Bank Balance"
              amount={balance?.bankBalance}
              icon={Landmark}
              color="bg-violet-50 text-violet-600"
            />
          </section>

          <BrandCollection
            data={day?.brandCollection}
            title={`${dayTitle} Brand Collection`}
            subtitle={`${dateLabel(data.selectedDate)} · Received transactions only`}
          />
          {balance?.unverifiedActiveAccounts > 0 && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-700">
              <AlertCircle size={16} className="shrink-0" />

              {balance.unverifiedActiveAccounts} active
              account(s) have unverified opening balances.
            </div>
          )}

          {/* DETAILED DAILY ACTIVITY */}

          <Panel
            title={`${dayTitle} Cash & Bank Activity`}
            subtitle={dateLabel(data.selectedDate)}
            action={
              <Link
                href="/transactions"
                className="flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
              >
                Transactions
                <ArrowUpRight size={13} />
              </Link>
            }
          >
            <DayActivity
              key={data.selectedDate}
              data={day}
            />
          </Panel>

          {/* MONTHLY ANALYTICS HEADER */}

          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Monthly Analytics
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  {monthLabel(data.month)}
                </p>
              </div>

              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600">
                <CalendarDays size={14} />
                {monthLabel(data.month)}
              </div>
            </div>

            {/* MONTHLY SUMMARY */}

            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm xl:grid-cols-4">
              {[
                {
                  title: "Monthly Received",
                  amount: monthly?.totalReceived,
                  color: "text-emerald-600",
                },
                {
                  title: "Monthly Payment",
                  amount: monthly?.totalPayment,
                  color: "text-rose-600",
                },
                {
                  title: "Monthly Net Flow",
                  amount: monthly?.netCashFlow,
                  color: "text-slate-900",
                },
                {
                  title: "Monthly Transfers",
                  amount: monthly?.transferAmount,
                  color: "text-blue-600",
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="min-w-0 rounded-xl bg-slate-50 p-3"
                >
                  <p className="text-[11px] font-medium text-slate-500">
                    {item.title}
                  </p>

                  <p className={`mt-2 break-all text-base font-extrabold ${item.color}`}>
                    {money(item.amount)}
                  </p>
                </div>
              ))}
            </div>

            {/* BRAND, EXPENSE HEAD AND ACCOUNT ANALYSIS */}

            <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-3">
              <BrandCollection
                data={data.brandCollection}
                title="Monthly Brand Collection"
                subtitle={`${monthLabel(data.month)} · Received transactions only`}
              />

              <ExpenseHeadAnalysis data={data.expenseHeadAnalysis} />

              <AccountBalances accounts={data.accountBalances || []} />
            </div>
            {/* TWO INDEPENDENT COLUMNS */}

            <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">

              {/* LEFT COLUMN */}

              <div className="min-w-0 space-y-4">

                <Panel
                  title="Daily Cash Flow"
                  subtitle="Click a date to update the dashboard"
                >
                  <DailyChart
                    rows={data.dailyActivity || []}
                    selectedDate={data.selectedDate}
                    onSelectDate={setDate}
                  />
                </Panel>

                <Panel title="Monthly Cash & Bank Activity">
                  <AccountBreakdown
                    breakdown={monthly?.breakdown}
                  />
                </Panel>

                <Panel
                  title={`${dayTitle} Expenses by Particular`}
                  subtitle={dateLabel(data.selectedDate)}
                >
                  <ExpenseList
                    rows={day?.paymentByParticular || []}
                    total={day?.totalPayment}
                  />
                </Panel>

              </div>

              {/* RIGHT COLUMN */}

              <div className="min-w-0 space-y-4">

                <Panel
                  title="Monthly Expenses by Particular"
                  subtitle={monthLabel(data.month)}
                >
                  <ExpenseList
                    rows={data.paymentAnalysis?.expenses || []}
                    total={monthly?.totalPayment}
                  />
                </Panel>

                <Panel
                  title="Collection Performance"
                  subtitle="Monthly received particulars"
                >
                  <CollectionPerformance
                    data={data.receivedPerformance}
                  />
                </Panel>

              </div>

            </div>

          </section>

          {/* QUICK ACCESS */}

          <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {shortcuts.map((item) => {
              const Icon = item.icon;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition hover:border-indigo-200 hover:bg-indigo-50"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                    <Icon size={17} />
                  </div>

                  <span className="flex-1 text-xs font-semibold text-slate-700">
                    {item.name}
                  </span>

                  <ArrowUpRight
                    size={13}
                    className="text-slate-400"
                  />
                </Link>
              );
            })}
          </section>

        </>
      )}

    </div>
  );
}
