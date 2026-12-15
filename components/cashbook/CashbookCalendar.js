
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/react/daygrid";
import interactionPlugin from "@fullcalendar/react/interaction";
import breezyThemePlugin from "@fullcalendar/react/themes/breezy";

import "@fullcalendar/react/skeleton.css";
import "@fullcalendar/react/themes/breezy/theme.css";
import "@fullcalendar/react/themes/breezy/palettes/indigo.css";

// ======================================================
// XO CASHBOOK - CALENDAR HELPERS
// ======================================================

const amountFormatter = new Intl.NumberFormat("en-BD", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function money(value) {
  const number = Number(value ?? 0);

  return `৳${amountFormatter.format(
    Number.isFinite(number) ? number : 0
  )}`;
}

function normalizeDate(value) {
  if (!value) return "";
  return String(value).slice(0, 10);
}

function dateLabel(value) {
  if (!value) return "Select a date";

  const date = new Date(`${value}T12:00:00Z`);

  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function getMonthEnd(month) {
  const [year, monthNumber] = month.split("-").map(Number);

  const lastDay = new Date(year, monthNumber, 0).getDate();

  return `${year}-${String(monthNumber).padStart(2, "0")}-${String(
    lastDay
  ).padStart(2, "0")}`;
}

function countDays(start, end) {
  if (!start || !end) return 0;

  const startTime = Date.parse(`${start}T00:00:00Z`);
  const endTime = Date.parse(`${end}T00:00:00Z`);

  if (!Number.isFinite(startTime) || !Number.isFinite(endTime)) {
    return 0;
  }

  return Math.max(
    0,
    Math.floor((endTime - startTime) / 86400000) + 1
  );
}

function isAccountOpenOnDay(day, account) {
  if (typeof day?.isAccountOpen === "boolean") {
    return day.isAccountOpen;
  }

  const openingDate = normalizeDate(account?.openingDate);

  if (!openingDate) return true;

  return day.date >= openingDate;
}

function hasActivity(day) {
  return [
    day?.totalReceived,
    day?.totalPayment,
    day?.transferIn,
    day?.transferOut,
  ].some((value) => Number(value ?? 0) > 0);
}

const entryTypes = {
  RECEIVED: {
    label: "Received",
    color: "text-emerald-700",
    background: "bg-emerald-50",
    sign: "+",
  },

  PAYMENT: {
    label: "Payment",
    color: "text-rose-700",
    background: "bg-rose-50",
    sign: "−",
  },

  TRANSFER_IN: {
    label: "Transfer In",
    color: "text-blue-700",
    background: "bg-blue-50",
    sign: "+",
  },

  TRANSFER_OUT: {
    label: "Transfer Out",
    color: "text-orange-700",
    background: "bg-orange-50",
    sign: "−",
  },

  OPENING_BALANCE: {
    label: "Opening Balance",
    color: "text-indigo-700",
    background: "bg-indigo-50",
    sign: "+",
  },
};

// ======================================================
// MAIN COMPONENT
// ======================================================

export default function CashbookCalendar() {
  const calendarRef = useRef(null);

  // ----------------------------------------------------
  // STATES
  // ----------------------------------------------------

  const [accounts, setAccounts] = useState([]);
  const [accountId, setAccountId] = useState("");

  // IMPORTANT:
  // Do not initialize with new Date() during render.
  // Next.js 16 prerenders Client Components.
  const [month, setMonth] = useState("");

  const [calendarTitle, setCalendarTitle] = useState("");

  const [report, setReport] = useState(null);
  const [selectedDate, setSelectedDate] = useState(null);

  const [accountsLoading, setAccountsLoading] = useState(true);
  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  // ----------------------------------------------------
  // INITIALIZE CURRENT MONTH AFTER MOUNT
  // ----------------------------------------------------

  useEffect(() => {
    const now = new Date();

    const current = `${now.getFullYear()}-${String(
      now.getMonth() + 1
    ).padStart(2, "0")}`;

    setMonth(current);
  }, []);

  // ====================================================
  // LOAD ACTIVE ACCOUNTS
  // ====================================================

  useEffect(() => {
    const controller = new AbortController();

    async function loadAccounts() {
      try {
        setAccountsLoading(true);
        setError("");

        const response = await fetch("/api/accounts", {
          cache: "no-store",
          signal: controller.signal,
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || "Failed to load accounts."
          );
        }

        const activeAccounts = (result.data || []).filter(
          (account) => account.isActive
        );

        setAccounts(activeAccounts);

        const preferredAccount =
          activeAccounts.find(
            (account) => account.accountType === "CASH"
          ) || activeAccounts[0];

        setAccountId(preferredAccount?.id || "");

      } catch (err) {
        if (err.name !== "AbortError") {
          setError(err.message || "Unable to load accounts.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setAccountsLoading(false);
        }
      }
    }

    loadAccounts();

    return () => controller.abort();
  }, []);

  // ====================================================
  // LOAD MONTHLY CASHBOOK
  // ====================================================

  useEffect(() => {
    // Wait until both account and month are available.
    if (!accountId || !month) return;

    const controller = new AbortController();

    async function loadCashbook() {
      try {
        setLoading(true);
        setError("");
        setReport(null);
        setSelectedDate(null);

        const url =
          `/api/reports/monthly-cashbook?accountId=${encodeURIComponent(
            accountId
          )}` +
          `&month=${encodeURIComponent(month)}`;

        const response = await fetch(url, {
          cache: "no-store",
          signal: controller.signal,
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || "Failed to load monthly cashbook."
          );
        }

        setReport(result);

        const dailySummary = Array.isArray(result.dailySummary)
          ? result.dailySummary
          : [];

        // Find the first available open day.
        const firstOpenDay = dailySummary.find((day) =>
          isAccountOpenOnDay(day, result.account)
        );

        // Fallback for months with no transactions.
        const periodStart =
          normalizeDate(result.period?.startDate) ||
          `${month}-01`;

        const periodEnd =
          normalizeDate(result.period?.endDate) ||
          getMonthEnd(month);

        const accountOpeningDate = normalizeDate(
          result.account?.openingDate
        );

        const fallbackDate =
          accountOpeningDate && accountOpeningDate > periodStart
            ? accountOpeningDate
            : periodStart;

        const initialSelectedDate =
          firstOpenDay?.date ||
          (fallbackDate <= periodEnd ? fallbackDate : null);

        setSelectedDate(initialSelectedDate);

      } catch (err) {
        if (err.name !== "AbortError") {
          setReport(null);
          setSelectedDate(null);
          setError(err.message || "Unable to load cashbook.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadCashbook();

    return () => controller.abort();

  }, [accountId, month]);

  // ====================================================
  // CALENDAR EVENTS
  // ====================================================

  const calendarEvents = useMemo(() => {
    const dailySummary = Array.isArray(report?.dailySummary)
      ? report.dailySummary
      : [];

    return dailySummary
      .filter((day) => isAccountOpenOnDay(day, report?.account))
      .map((day) => ({
        id: day.date,
        title: "Daily Cashbook",
        date: day.date,
        allDay: true,
        extendedProps: { day },
      }));

  }, [report]);

  // ====================================================
  // CUSTOM CALENDAR EVENT
  // ====================================================

  const renderEventContent = useCallback((info) => {
    const day = info.event.extendedProps.day;

    const rows = [
      {
        label: "Received",
        value: day.totalReceived,
        className: "received",
        sign: "+",
      },
      {
        label: "Payment",
        value: day.totalPayment,
        className: "payment",
        sign: "−",
      },
      {
        label: "Transfer In",
        value: day.transferIn,
        className: "transfer-in",
        sign: "+",
      },
      {
        label: "Transfer Out",
        value: day.transferOut,
        className: "transfer-out",
        sign: "−",
      },
    ].filter((row) => Number(row.value ?? 0) > 0);

    return (
      <div className="cashbook-event-content">

        {rows.length > 0 ? (
          rows.map((row) => (
            <div
              key={row.className}
              className={`cashbook-event-line cashbook-${row.className}`}
            >
              <span>{row.label}</span>

              <strong>
                {row.sign}
                {money(row.value)}
              </strong>
            </div>
          ))
        ) : (
          <div className="cashbook-no-activity">
            No activity
          </div>
        )}

        <div className="cashbook-event-closing">
          <span>Closing</span>
          <strong>{money(day.closingBalance)}</strong>
        </div>

      </div>
    );
  }, []);

  // ====================================================
  // CALENDAR NAVIGATION
  // ====================================================

  const handleDatesSet = useCallback((info) => {
    const date = info.view.currentStart;

    const newMonth = `${date.getFullYear()}-${String(
      date.getMonth() + 1
    ).padStart(2, "0")}`;

    setCalendarTitle(info.view.title);

    setMonth((previous) =>
      previous === newMonth ? previous : newMonth
    );

  }, []);

  const handleDateClick = useCallback((info) => {
    setSelectedDate(info.dateStr);
  }, []);

  const handleEventClick = useCallback((info) => {
    if (info.event.startStr) {
      setSelectedDate(info.event.startStr.slice(0, 10));
    }
  }, []);

  const goPrevious = () => {
    calendarRef.current?.getApi().prev();
  };

  const goNext = () => {
    calendarRef.current?.getApi().next();
  };

  const goToday = () => {
    calendarRef.current?.getApi().today();
  };

  // ====================================================
  // SELECTED DAY DATA
  // ====================================================

  const selectedDay = useMemo(() => {
    return report?.dailySummary?.find(
      (day) => day.date === selectedDate
    );
  }, [report, selectedDate]);

  const selectedEntries = useMemo(() => {
    return (
      report?.entries?.filter(
        (entry) => entry.date === selectedDate
      ) || []
    );
  }, [report, selectedDate]);

  const selectedAccount = accounts.find(
    (account) => account.id === accountId
  );

  const accountOpeningDate = normalizeDate(
    report?.account?.openingDate
  );

  const selectedDateIsOpen =
    !!selectedDate &&
    (
      selectedDay
        ? isAccountOpenOnDay(selectedDay, report?.account)
        : !accountOpeningDate || selectedDate >= accountOpeningDate
    );

  // ====================================================
  // MONTHLY SUMMARY
  // ====================================================

  const summary = report?.summary;

  const summaryCards = summary
    ? [
        {
          label: "Opening Balance",
          value: summary.openingBalance,
          color: "text-slate-900",
        },
        {
          label: "Total Received",
          value: summary.totalReceived,
          color: "text-emerald-700",
        },
        {
          label: "Total Payment",
          value: summary.totalPayment,
          color: "text-rose-700",
        },
        {
          label: "Transfer In",
          value: summary.transferIn,
          color: "text-blue-700",
        },
        {
          label: "Transfer Out",
          value: summary.transferOut,
          color: "text-orange-700",
        },
        {
          label: "Closing Balance",
          value: summary.closingBalance,
          color: "text-white",
          highlight: true,
        },
      ]
    : [];

  // ====================================================
  // REPORT STATISTICS
  // ====================================================

  const dailySummary = Array.isArray(report?.dailySummary)
    ? report.dailySummary
    : [];

  const periodStart =
    normalizeDate(report?.period?.startDate) ||
    (month ? `${month}-01` : "");

  const periodEnd =
    normalizeDate(report?.period?.endDate) ||
    (month ? getMonthEnd(month) : "");

  const totalCalendarDays =
    report?.period?.totalCalendarDays ??
    countDays(periodStart, periodEnd);

  const daysWithTransactions =
    report?.period?.daysWithTransactions ??
    dailySummary.filter(hasActivity).length;

  const totalTransactions =
    summary?.transactionCount ??
    summary?.entryCount ??
    report?.entries?.length ??
    0;

  // ====================================================
  // RENDER
  // ====================================================

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">

      <div className="mx-auto max-w-[1600px] space-y-6">

        {/* ==========================================
            HEADER
        ========================================== */}

        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">

          <div>

            <div className="mb-1 flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-indigo-600" />

              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600">
                XO CASHBOOK
              </p>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Cashbook Calendar
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Daily financial activity and account balances.
            </p>

          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">

            <label className="text-xs font-semibold text-slate-500">
              SELECT ACCOUNT

              <select
                value={accountId}
                onChange={(e) => {
                  setAccountId(e.target.value);
                  setSelectedDate(null);
                }}
                disabled={
                  accountsLoading || accounts.length === 0
                }
                className="mt-1 block min-w-[220px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              >
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </select>

            </label>

          </div>

        </div>

        {/* ==========================================
            ACCOUNT STATUS
        ========================================== */}

        {selectedAccount && (

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">

            <div>
              <p className="text-xs text-slate-500">
                Current account
              </p>

              <p className="font-semibold text-slate-900">
                {selectedAccount.name}
              </p>
            </div>

            <div className="flex items-center gap-2">

              <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                {selectedAccount.accountType}
              </span>

              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  selectedAccount.openingBalanceVerified
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-amber-50 text-amber-700"
                }`}
              >
                {selectedAccount.openingBalanceVerified
                  ? "Opening Verified"
                  : "Opening Unverified"}
              </span>

            </div>

          </div>

        )}

        {/* ==========================================
            ERROR MESSAGE
        ========================================== */}

        {error && (

          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            {error}
          </div>

        )}

        {/* ==========================================
            MONTHLY SUMMARY CARDS
        ========================================== */}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">

          {summaryCards.map((card) => (

            <div
              key={card.label}
              className={`rounded-2xl border p-4 shadow-sm ${
                card.highlight
                  ? "border-slate-900 bg-slate-900"
                  : "border-slate-200 bg-white"
              }`}
            >

              <p
                className={`text-xs font-medium ${
                  card.highlight
                    ? "text-slate-300"
                    : "text-slate-500"
                }`}
              >
                {card.label}
              </p>

              <p
                className={`mt-2 break-all text-lg font-bold tracking-tight ${
                  card.highlight ? "text-white" : card.color
                }`}
              >
                {money(card.value)}
              </p>

            </div>

          ))}

        </div>

        {/* ==========================================
            CALENDAR + DAILY DETAILS
        ========================================== */}

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">

          {/* ======================================
              CALENDAR
          ====================================== */}

          <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5">

            {/* CALENDAR HEADER */}

            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">

              <div>

                <h2 className="text-lg font-bold text-slate-900">
                  {calendarTitle || month || "Loading calendar..."}
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  Select any date to view its cashbook details.
                </p>

              </div>

              <div className="flex items-center gap-1.5">

                <button
                  type="button"
                  onClick={goPrevious}
                  disabled={!month}
                  aria-label="Previous month"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-40"
                >
                  ←
                </button>

                <button
                  type="button"
                  onClick={goToday}
                  disabled={!month}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-40"
                >
                  Today
                </button>

                <button
                  type="button"
                  onClick={goNext}
                  disabled={!month}
                  aria-label="Next month"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-40"
                >
                  →
                </button>

              </div>

            </div>

            {/* LEGEND */}

            <div className="mb-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-600">

              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Received
              </span>

              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                Payment
              </span>

              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-blue-500" />
                Transfer In
              </span>

              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-orange-500" />
                Transfer Out
              </span>

            </div>

            {/* CALENDAR BODY */}

            <div className="cashbook-calendar relative">

              {loading && (

                <div className="absolute inset-0 z-20 flex items-center justify-center rounded-xl bg-white/75 backdrop-blur-[2px]">

                  <div className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 shadow-lg">
                    Loading cashbook...
                  </div>

                </div>

              )}

              {month ? (

                <FullCalendar
                  ref={calendarRef}

                  plugins={[
                    breezyThemePlugin,
                    dayGridPlugin,
                    interactionPlugin,
                  ]}

                  initialView="dayGridMonth"

                  // Use a deterministic date string.
                  // Never use new Date() here.
                  initialDate={`${month}-01`}

                  headerToolbar={false}

                  firstDay={0}

                  fixedWeekCount={false}

                  showNonCurrentDates={false}

                  height="auto"

                  contentHeight="auto"

                  dayHeaderFormat={{
                    weekday: "short",
                  }}

                  dayMaxEvents={false}

                  eventDisplay="block"

                  events={calendarEvents}

                  eventContent={renderEventContent}

                  eventClick={handleEventClick}

                  dateClick={handleDateClick}

                  datesSet={handleDatesSet}

                  editable={false}

                  selectable={false}
                />

              ) : (

                <div className="flex min-h-[300px] items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-500">
                  Preparing calendar...
                </div>

              )}

            </div>

            {/* CALENDAR FOOTER */}

            {report && (

              <div className="mt-4 flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500">

                <span>
                  {totalCalendarDays} calendar days
                </span>

                <span>
                  {daysWithTransactions} days with activity
                </span>

                <span>
                  {totalTransactions} total entries
                </span>

              </div>

            )}

          </section>

          {/* ======================================
              DAILY CASHBOOK DETAILS
          ====================================== */}

          <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

            {/* DAILY HEADER */}

            <div className="border-b border-slate-100 pb-4">

              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                DAILY CASHBOOK
              </p>

              <h2 className="mt-1 text-lg font-bold text-slate-900">
                {dateLabel(selectedDate)}
              </h2>

            </div>

            {/* NO DATE SELECTED */}

            {!selectedDate ? (

              <div className="py-10 text-center text-sm text-slate-500">
                Select a calendar date to see details.
              </div>

            ) : !selectedDateIsOpen ? (

              /* ACCOUNT NOT OPEN */

              <div className="mt-5 rounded-xl bg-slate-50 p-4 text-center">

                <p className="font-semibold text-slate-700">
                  Account Not Opened
                </p>

                <p className="mt-1 text-xs text-slate-500">
                  This account was not operational on this date.
                </p>

              </div>

            ) : !selectedDay ? (

              /* NO DAILY DATA */

              <div className="mt-5 rounded-xl border border-dashed border-slate-200 p-5 text-center">

                <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-50 text-xl text-slate-400">
                  <span>▤</span>
                </div>

                <p className="text-sm font-semibold text-slate-700">
                  No Activity Recorded
                </p>

                <p className="mt-1 text-xs text-slate-500">
                  No daily cashbook data is available for this date.
                </p>

              </div>

            ) : (

              /* DAILY DATA */

              <>

                {/* DAILY SUMMARY */}

                <div className="mt-5 grid grid-cols-2 gap-2">

                  {[
                    ["Opening", selectedDay.openingBalance],
                    ["Received", selectedDay.totalReceived],
                    ["Payment", selectedDay.totalPayment],
                    ["Transfer In", selectedDay.transferIn],
                    ["Transfer Out", selectedDay.transferOut],
                    ["Closing", selectedDay.closingBalance],
                  ].map(([label, value]) => (

                    <div
                      key={label}
                      className={`rounded-xl p-3 ${
                        label === "Closing"
                          ? "col-span-2 bg-slate-900"
                          : "bg-slate-50"
                      }`}
                    >

                      <p
                        className={`text-xs ${
                          label === "Closing"
                            ? "text-slate-300"
                            : "text-slate-500"
                        }`}
                      >
                        {label}
                      </p>

                      <p
                        className={`mt-1 break-all text-sm font-bold ${
                          label === "Closing"
                            ? "text-white"
                            : "text-slate-900"
                        }`}
                      >
                        {money(value)}
                      </p>

                    </div>

                  ))}

                </div>

                {/* DAILY TRANSACTIONS */}

                <div className="mt-6">

                  <div className="flex items-center justify-between">

                    <h3 className="font-bold text-slate-900">
                      Transactions
                    </h3>

                    <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                      {selectedEntries.length}
                    </span>

                  </div>

                  {selectedEntries.length === 0 ? (

                    <div className="mt-3 rounded-xl border border-dashed border-slate-200 p-5 text-center">

                      <p className="text-sm font-medium text-slate-600">
                        No transactions
                      </p>

                      <p className="mt-1 text-xs text-slate-400">
                        No financial activity on this date.
                      </p>

                    </div>

                  ) : (

                    <div className="mt-3 space-y-3">

                      {selectedEntries.map((entry) => {

                        const meta =
                          entryTypes[entry.type] ||
                          entryTypes.RECEIVED;

                        return (

                          <div
                            key={entry.id}
                            className="rounded-xl border border-slate-100 p-3"
                          >

                            <div className="flex items-start justify-between gap-2">

                              <div className="min-w-0">

                                <span
                                  className={`inline-block rounded-md px-2 py-1 text-[10px] font-bold ${meta.background} ${meta.color}`}
                                >
                                  {meta.label}
                                </span>

                                <p className="mt-2 break-words text-sm font-semibold text-slate-800">
                                  {entry.description}
                                </p>

                              </div>

                              <p
                                className={`shrink-0 text-sm font-bold ${meta.color}`}
                              >
                                {meta.sign}
                                {money(entry.amount)}
                              </p>

                            </div>

                            {entry.narration && (

                              <p className="mt-2 break-words text-xs text-slate-500">
                                {entry.narration}
                              </p>

                            )}

                            {entry.reference && (

                              <p className="mt-1 text-[10px] text-slate-400">
                                Ref: {entry.reference}
                              </p>

                            )}

                            <div className="mt-3 flex justify-between border-t border-slate-100 pt-2 text-xs">

                              <span className="text-slate-500">
                                Running Balance
                              </span>

                              <strong className="text-slate-800">
                                {money(entry.balance)}
                              </strong>

                            </div>

                          </div>

                        );
                      })}

                    </div>

                  )}

                </div>

              </>

            )}

          </aside>

        </div>

        {/* ==========================================
            NO ACTIVE ACCOUNTS
        ========================================== */}

        {accounts.length === 0 && !accountsLoading && (

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            No active accounts found. Please activate an account first.
          </div>

        )}

      </div>

    </main>
  );
}
