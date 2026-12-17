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
// XO CASHBOOK - HELPERS
// ======================================================

const amountFormatter = new Intl.NumberFormat("en-BD", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function toNumber(value) {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

function money(value) {
  return `৳${amountFormatter.format(toNumber(value))}`;
}

function normalizeDate(value) {
  if (!value) return "";
  return String(value).slice(0, 10);
}

function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function dateLabel(value) {
  if (!value) return "Select a date";

  const date = new Date(`${value}T12:00:00Z`);

  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function monthLabel(value) {
  if (!value) return "Loading calendar";

  const date = new Date(`${value}-01T12:00:00Z`);

  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function getMonthEnd(month) {
  if (!month || !/^\d{4}-\d{2}$/.test(month)) return "";

  const [year, monthNumber] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();

  return `${year}-${String(monthNumber).padStart(2, "0")}-${String(
    lastDay
  ).padStart(2, "0")}`;
}

function countDays(start, end) {
  if (!start || !end) return 0;

  const startTime = Date.parse(`${start}T00:00:00Z`);
  const endTime = Date.parse(`${end}T00:00:00Z`);

  if (!Number.isFinite(startTime) || !Number.isFinite(endTime)) return 0;

  return Math.max(
    0,
    Math.floor((endTime - startTime) / 86400000) + 1
  );
}

function isAccountOpenOnDay(day, account, period) {
  if (typeof day?.isAccountOpen === "boolean") {
    return day.isAccountOpen;
  }

  if (day?.status === "NOT_OPENED") return false;

  const operationalStartDate =
    normalizeDate(period?.accountOperationalStartDate) ||
    normalizeDate(account?.openingDate);

  if (!operationalStartDate) return true;

  return normalizeDate(day?.date) >= operationalStartDate;
}

function hasActivity(day) {
  if (day?.hasTransactions || day?.hasEntries) {
    return true;
  }

  return [
    day?.accountOpeningBalance,
    day?.totalReceived,
    day?.totalPayment,
    day?.transferIn,
    day?.transferOut,
  ].some((value) => toNumber(value) > 0);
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

const calendarPlugins = [
  dayGridPlugin,
  interactionPlugin,
  breezyThemePlugin,
];

// ======================================================
// MAIN COMPONENT
// ======================================================

export default function CashbookCalendar() {
  const calendarRef = useRef(null);

  const [accounts, setAccounts] = useState([]);
  const [accountId, setAccountId] = useState("");
  const [month, setMonth] = useState("");
  const [calendarTitle, setCalendarTitle] = useState("");

  const [report, setReport] = useState(null);
  const [selectedDate, setSelectedDate] = useState(null);

  const [accountsLoading, setAccountsLoading] = useState(true);
  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [accountRefreshKey, setAccountRefreshKey] = useState(0);

  // ======================================================
  // AUTOMATIC TRANSFER SYNCHRONIZATION
  // ======================================================

  useEffect(() => {
    function refreshForTransfer(detail) {
      if (!detail || detail.entity !== "transfer") return;

      const affectedAccountIds = Array.isArray(detail.accountIds)
        ? detail.accountIds.map((id) => String(id))
        : [];

      if (
        affectedAccountIds.length > 0 &&
        !affectedAccountIds.includes(String(accountId))
      ) {
        return;
      }

      setRefreshKey((current) => current + 1);
    }

    function handleSameTab(event) {
      refreshForTransfer(event.detail);
    }

    function handleOtherTab(event) {
      if (
        event.key !== "xo-cashbook-data-changed" ||
        !event.newValue
      ) {
        return;
      }

      try {
        refreshForTransfer(JSON.parse(event.newValue));
      } catch (syncError) {
        console.error(
          "Unable to read cashbook sync notification:",
          syncError
        );
      }
    }

    window.addEventListener(
      "xo-cashbook-data-changed",
      handleSameTab
    );

    window.addEventListener("storage", handleOtherTab);

    return () => {
      window.removeEventListener(
        "xo-cashbook-data-changed",
        handleSameTab
      );

      window.removeEventListener("storage", handleOtherTab);
    };
  }, [accountId]);

  // ======================================================
  // INITIALIZE CURRENT MONTH
  // ======================================================

  useEffect(() => {
    const now = new Date();

    const currentMonth = `${now.getFullYear()}-${String(
      now.getMonth() + 1
    ).padStart(2, "0")}`;

    setMonth(currentMonth);
  }, []);

  // ======================================================
  // LOAD ACTIVE ACCOUNTS
  // ======================================================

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

        if (!response.ok || !result?.success) {
          throw new Error(
            result?.message || "Failed to load accounts."
          );
        }

        const accountList = Array.isArray(result.data)
          ? result.data
          : [];

        const activeAccounts = accountList.filter(
          (account) => account?.isActive
        );

        setAccounts(activeAccounts);

        const preferredAccount =
          activeAccounts.find(
            (account) => account.accountType === "CASH"
          ) || activeAccounts[0];

        setAccountId(preferredAccount?.id || "");
      } catch (err) {
        if (err.name !== "AbortError") {
          setAccounts([]);
          setAccountId("");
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
  }, [accountRefreshKey]);

  // ======================================================
  // LOAD MONTHLY CASHBOOK
  // ======================================================

  useEffect(() => {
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

        if (!response.ok || !result?.success) {
          throw new Error(
            result?.message || "Failed to load monthly cashbook."
          );
        }

        setReport(result);

        const dailySummary = Array.isArray(result.dailySummary)
          ? result.dailySummary
          : [];

        const firstOpenDay = dailySummary.find((day) =>
          isAccountOpenOnDay(day, result.account, result.period)
        );

        const today = getLocalDateString();

        const periodStart =
          normalizeDate(result.period?.startDate) || `${month}-01`;

        const periodEnd =
          normalizeDate(result.period?.endDate) || getMonthEnd(month);

        const accountOperationalStart =
          normalizeDate(result.period?.accountOperationalStartDate) ||
          normalizeDate(result.account?.openingDate);

        const todaySummary = dailySummary.find(
          (day) => normalizeDate(day.date) === today
        );

        const todayIsWithinPeriod =
          today.slice(0, 7) === month &&
          today >= periodStart &&
          today <= periodEnd;

        const todayIsOperational =
          !accountOperationalStart ||
          today >= accountOperationalStart;

        const todayIsOpen =
          todayIsWithinPeriod &&
          todayIsOperational &&
          (!todaySummary ||
            isAccountOpenOnDay(
              todaySummary,
              result.account,
              result.period
            ));

        setSelectedDate(
          todayIsOpen
            ? today
            : normalizeDate(firstOpenDay?.date) || null
        );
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
  }, [accountId, month, refreshKey]);

  // ======================================================
  // CALENDAR EVENTS
  // ======================================================

  const calendarEvents = useMemo(() => {
    const dailySummary = Array.isArray(report?.dailySummary)
      ? report.dailySummary
      : [];

    return dailySummary
      .filter((day) =>
        isAccountOpenOnDay(day, report?.account, report?.period)
      )
      .map((day) => ({
        id: day.date,
        title: "Daily Cashbook",
        date: normalizeDate(day.date),
        allDay: true,
        extendedProps: { day },
      }));
  }, [report]);

  // ======================================================
  // CUSTOM EVENT CONTENT
  // ======================================================

  const renderEventContent = useCallback((info) => {
    const day = info.event.extendedProps.day;

    const rows = [
      {
        label: "Account Opening",
        value: day.accountOpeningBalance,
        className: "opening",
        sign: "+",
      },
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
    ].filter((row) => toNumber(row.value) > 0);

    const entryCount = day.transactionCount ?? day.entryCount ?? 0;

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
            {hasActivity(day)
              ? `${entryCount} ledger entries`
              : "No activity"}
          </div>
        )}

        <div className="cashbook-event-closing">
          <span>Closing</span>
          <strong>{money(day.closingBalance)}</strong>
        </div>
      </div>
    );
  }, []);

  // ======================================================
  // CALENDAR NAVIGATION
  // ======================================================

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
    setSelectedDate(normalizeDate(info.dateStr));
  }, []);

  const handleEventClick = useCallback((info) => {
    if (info.event.startStr) {
      setSelectedDate(normalizeDate(info.event.startStr));
    }
  }, []);

  const handleDayCellClass = useCallback(
    (info) => {
      const cellDate = getLocalDateString(info.date);

      return cellDate === selectedDate
        ? "cashbook-selected-day"
        : "";
    },
    [selectedDate]
  );

  const handleDayNumberClass = useCallback(
  (info) => {
    const cellDate = getLocalDateString(info.date);

    return cellDate === selectedDate
      ? "cashbook-selected-day-number"
      : "";
  },
  [selectedDate]
);

  const goPrevious = () => {
    calendarRef.current?.getApi().prev();
  };

  const goNext = () => {
    calendarRef.current?.getApi().next();
  };

  const goToday = () => {
    const today = getLocalDateString();

    setSelectedDate(today);

    calendarRef.current?.getApi().today();
  };

  const handleMonthChange = (event) => {
    const nextMonth = event.target.value;

    if (!/^\d{4}-\d{2}$/.test(nextMonth)) return;

    setMonth(nextMonth);
    setSelectedDate(null);

    calendarRef.current?.getApi().gotoDate(`${nextMonth}-01`);
  };

  // ======================================================
  // SELECTED DAY / ENTRIES
  // ======================================================

  const dailySummary = Array.isArray(report?.dailySummary)
    ? report.dailySummary
    : [];

  const selectedDay = useMemo(
    () =>
      dailySummary.find(
        (day) => normalizeDate(day.date) === selectedDate
      ) || null,
    [dailySummary, selectedDate]
  );

  const selectedEntries = useMemo(() => {
    const entries = Array.isArray(report?.entries)
      ? report.entries
      : [];

    return entries.filter(
      (entry) => normalizeDate(entry.date) === selectedDate
    );
  }, [report, selectedDate]);

  const selectedAccount =
    report?.account || accounts.find((account) => account.id === accountId);

  const operationalStartDate =
    normalizeDate(report?.period?.accountOperationalStartDate) ||
    normalizeDate(report?.account?.openingDate) ||
    normalizeDate(selectedAccount?.openingDate);

  const selectedDateIsOpen = selectedDate
    ? selectedDay
      ? isAccountOpenOnDay(
          selectedDay,
          report?.account,
          report?.period
        )
      : !operationalStartDate || selectedDate >= operationalStartDate
    : false;

  // ======================================================
  // MONTHLY SUMMARY CARDS
  // ======================================================

  const summary = report?.summary;

  const summaryCards = useMemo(() => {
    if (!summary) return [];

    return [
      {
        label: "Opening Balance",
        value: summary.openingBalance,
        color: "text-slate-900",
      },
      {
        label: "Account Opening",
        value: summary.accountOpeningBalanceDuringMonth,
        color: "text-indigo-700",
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
        label: "Net Cash Flow",
        value: summary.netCashFlow,
        color: "text-slate-900",
      },
      {
        label: "Closing Balance",
        value: summary.closingBalance,
        color: "text-white",
        highlight: true,
      },
    ];
  }, [summary]);

  // ======================================================
  // REPORT STATISTICS
  // ======================================================

  const periodStart =
    normalizeDate(report?.period?.startDate) ||
    (month ? `${month}-01` : "");

  const periodEnd =
    normalizeDate(report?.period?.endDate) ||
    (month ? getMonthEnd(month) : "");

  const totalCalendarDays =
    report?.period?.totalCalendarDays ??
    countDays(periodStart, periodEnd);

  const accountOpenDays =
    report?.period?.accountOpenDays ??
    dailySummary.filter((day) =>
      isAccountOpenOnDay(day, report?.account, report?.period)
    ).length;

  const daysWithTransactions =
    report?.period?.daysWithTransactions ??
    dailySummary.filter(
      (day) =>
        isAccountOpenOnDay(day, report?.account, report?.period) &&
        hasActivity(day)
    ).length;

  const noTransactionDays =
    report?.period?.noTransactionDays ??
    Math.max(accountOpenDays - daysWithTransactions, 0);

  const totalTransactions =
    summary?.transactionCount ??
    summary?.entryCount ??
    (Array.isArray(report?.entries) ? report.entries.length : 0);

  const totalEntries =
    summary?.entryCount ??
    (Array.isArray(report?.entries) ? report.entries.length : 0);

  const accountNotOpenedThisMonth =
    !!report && accountOpenDays === 0;

  // ======================================================
  // DAILY SUMMARY METRICS
  // ======================================================

  const dailyCards = selectedDay
    ? [
        {
          label: "Opening Balance",
          value: selectedDay.openingBalance,
        },
        ...(toNumber(selectedDay.accountOpeningBalance) !== 0
          ? [
              {
                label: "Account Opening",
                value: selectedDay.accountOpeningBalance,
              },
            ]
          : []),
        {
          label: "Received",
          value: selectedDay.totalReceived,
        },
        {
          label: "Payment",
          value: selectedDay.totalPayment,
        },
        {
          label: "Transfer In",
          value: selectedDay.transferIn,
        },
        {
          label: "Transfer Out",
          value: selectedDay.transferOut,
        },
        {
          label: "Net Movement",
          value: selectedDay.netMovement,
        },
        {
          label: "Closing Balance",
          value: selectedDay.closingBalance,
          highlight: true,
        },
      ]
    : [];

  // ======================================================
  // RENDER
  // ======================================================

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1600px] space-y-6">

        {/* HEADER */}
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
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

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="text-xs font-semibold text-slate-500">
              SELECT ACCOUNT

              <select
                value={accountId}
                onChange={(event) => {
                  setAccountId(event.target.value);
                  setSelectedDate(null);
                }}
                disabled={accountsLoading || accounts.length === 0}
                className="mt-1 block min-w-[220px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:cursor-not-allowed disabled:bg-slate-100"
              >
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={() => setRefreshKey((value) => value + 1)}
              disabled={!accountId || !month || loading}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              ↻ Refresh
            </button>
          </div>
        </div>

        {/* ACCOUNT STATUS */}
        {selectedAccount && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <div>
              <p className="text-xs text-slate-500">Current account</p>

              <p className="font-semibold text-slate-900">
                {selectedAccount.name}
              </p>

              <p className="mt-0.5 text-xs text-slate-500">
                Opened: {normalizeDate(selectedAccount.openingDate) || "—"}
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

        {/* ERROR */}
        {error && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            <span>{error}</span>

            <button
              type="button"
              onClick={() => {
                if (!accountId) {
                  setAccountRefreshKey((value) => value + 1);
                } else {
                  setRefreshKey((value) => value + 1);
                }
              }}
              className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              Try again
            </button>
          </div>
        )}

        {/* MONTHLY SUMMARY */}
        {summaryCards.length > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-8">
            {summaryCards.map((card) => (
              <div
                key={card.label}
                className={`min-w-0 rounded-2xl border p-4 shadow-sm ${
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
        )}

        {/* ACCOUNT NOT OPENED MESSAGE */}
        {accountNotOpenedThisMonth && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <p className="font-semibold text-amber-900">
              Account was not opened during this month.
            </p>

            <p className="mt-1 text-sm text-amber-800">
              This calendar month is before the account opening date. No
              opening, closing, or running balance is calculated for these
              dates.
            </p>
          </div>
        )}

        {/* CALENDAR + DAILY DETAILS */}
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">

          {/* CALENDAR */}
          <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5">

            {/* CALENDAR HEADER */}
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {calendarTitle || monthLabel(month)}
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  Select any date to view its cashbook details.
                </p>
              </div>

              <div className="flex flex-wrap items-end gap-2">
                <label className="text-xs font-semibold text-slate-500">
                  MONTH

                  <input
                    type="month"
                    value={month}
                    onChange={handleMonthChange}
                    className="mt-1 block rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                </label>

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
                  plugins={calendarPlugins}
                  initialView="dayGridMonth"
                  initialDate={`${month}-01`}
                  headerToolbar={false}
                  firstDay={0}
                  fixedWeekCount={false}
                  showNonCurrentDates={false}
                  height="auto"
                  contentHeight="auto"
                  dayHeaderFormat={{ weekday: "short" }}
                  dayMaxEvents={false}
                  eventDisplay="block"
                  events={calendarEvents}
                  eventContent={renderEventContent}
                  eventClick={handleEventClick}
                  dateClick={handleDateClick}
                  dayCellClass={handleDayCellClass}
                  dayCellTopInnerClass={handleDayNumberClass}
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
                <span>{totalCalendarDays} calendar days</span>
                <span>{accountOpenDays} account-open days</span>
                <span>{daysWithTransactions} days with transactions</span>
                <span>{noTransactionDays} days without transactions</span>
                <span>{totalTransactions} transactions</span>
                <span>{totalEntries} ledger entries</span>
              </div>
            )}
          </section>

          {/* DAILY CASHBOOK DETAILS */}
          <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="border-b border-slate-100 pb-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                DAILY CASHBOOK
              </p>

              <h2 className="mt-1 text-lg font-bold text-slate-900">
                {dateLabel(selectedDate)}
              </h2>

              {selectedDate && selectedDay && (
                <p className="mt-1 text-xs text-slate-500">
                  {selectedDay.status === "OPEN"
                    ? "Account operational"
                    : selectedDay.status}
                </p>
              )}
            </div>

            {!selectedDate ? (
              <div className="py-10 text-center text-sm text-slate-500">
                {accountNotOpenedThisMonth
                  ? "Select a date to confirm that the account was not yet open."
                  : "Select a calendar date to see details."}
              </div>
            ) : !selectedDateIsOpen ? (
              <div className="mt-5 rounded-xl bg-slate-50 p-4 text-center">
                <p className="font-semibold text-slate-700">
                  Account Not Opened
                </p>

                <p className="mt-1 text-xs text-slate-500">
                  This account was not operational on this date. Balance
                  figures are intentionally not displayed.
                </p>
              </div>
            ) : !selectedDay ? (
              <div className="mt-5 rounded-xl border border-dashed border-slate-200 p-5 text-center">
                <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-50 text-xl text-slate-400">
                  ▤
                </div>

                <p className="text-sm font-semibold text-slate-700">
                  No Daily Data
                </p>

                <p className="mt-1 text-xs text-slate-500">
                  No daily cashbook data is available for this date.
                </p>
              </div>
            ) : (
              <>
                {/* DAILY SUMMARY */}
                <div className="mt-5 grid grid-cols-2 gap-2">
                  {dailyCards.map((card) => (
                    <div
                      key={card.label}
                      className={`rounded-xl p-3 ${
                        card.highlight
                          ? "col-span-2 bg-slate-900"
                          : "bg-slate-50"
                      }`}
                    >
                      <p
                        className={`text-xs ${
                          card.highlight
                            ? "text-slate-300"
                            : "text-slate-500"
                        }`}
                      >
                        {card.label}
                      </p>

                      <p
                        className={`mt-1 break-all text-sm font-bold ${
                          card.highlight
                            ? "text-white"
                            : "text-slate-900"
                        }`}
                      >
                        {money(card.value)}
                      </p>
                    </div>
                  ))}
                </div>

                {/* DAILY TRANSACTIONS */}
                <div className="mt-6">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-slate-900">
                      Ledger Entries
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
                        No financial entries were recorded on this date.
                      </p>
                    </div>
                  ) : (
                    <div className="mt-3 max-h-[620px] space-y-3 overflow-y-auto pr-1">
                      {selectedEntries.map((entry) => {
                        const meta = entryTypes[entry.type] || {
                          label: entry.type || "Entry",
                          color: "text-slate-700",
                          background: "bg-slate-100",
                          sign: "",
                        };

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
                                  {entry.description || "Cashbook entry"}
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
                              <p className="mt-1 break-all text-[10px] text-slate-400">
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

        {/* ACCOUNT LOADING / EMPTY STATES */}
        {accountsLoading && (
          <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500">
            Loading accounts...
          </div>
        )}

        {accounts.length === 0 && !accountsLoading && !error && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            No active accounts found. Please activate an account first.
          </div>
        )}
      </div>
    </main>
  );
}