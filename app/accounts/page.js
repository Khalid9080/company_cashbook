
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  Wallet,
  Landmark,
  Banknote,
  Plus,
  Search,
  RefreshCw,
  Pencil,
  CheckCircle2,
  AlertTriangle,
  Power,
  X,
  ShieldCheck,
  CircleDollarSign,
  Users,
  Building2,
} from "lucide-react";

import DatePicker from "../../components/ui/DatePicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const initialForm = {
  name: "",
  accountType: "CASH",
  openingBalance: "0.00",
  openingDate: "",
};

function formatMoney(value) {
  return "\u09F3 " + Number(value || 0).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function dateInputValue(value) {
  if (!value) return "";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? ""
    : date.toISOString().slice(0, 10);
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function normalizeMoney(value) {
  const match = String(value)
    .trim()
    .match(/^(-?)(\d+)(?:\.(\d{0,2}))?$/);

  if (!match) return String(value);

  const whole = match[2].replace(/^0+(?=\d)/, "") || "0";

  const fraction = (match[3] || "")
    .padEnd(2, "0")
    .replace(/0+$/, "");

  const isZero = whole === "0" && !fraction;

  return `${match[1] && !isZero ? "-" : ""}${whole}${
    fraction ? `.${fraction}` : ""
  }`;
}

export default function AccountsPage() {
  const [accounts, setAccounts] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const [showForm, setShowForm] = useState(false);
  const [editingAccount, setEditingAccount] = useState(null);

  const [form, setForm] = useState(initialForm);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // ==================================================
  // LOAD ACCOUNTS
  // ==================================================

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/accounts", {
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Failed to load accounts"
        );
      }

      setAccounts(result.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  // ==================================================
  // FORM MANAGEMENT
  // ==================================================

  function openCreateForm() {
    setEditingAccount(null);
    setForm(initialForm);
    setError("");
    setSuccess("");
    setShowForm(true);
  }

  function openEditForm(account) {
    setEditingAccount(account);

    setForm({
      name: account.name,
      accountType: account.accountType,
      openingBalance: String(account.openingBalance),
      openingDate: dateInputValue(account.openingDate),
    });

    setError("");
    setSuccess("");
    setShowForm(true);
  }

  function closeForm() {
    if (saving) return;

    setShowForm(false);
    setEditingAccount(null);
    setForm(initialForm);
    setError("");
  }

  // ==================================================
  // CREATE / UPDATE ACCOUNT
  // ==================================================

  async function handleSubmit(e) {
    e.preventDefault();

    const name = form.name.trim();
    const balance = String(form.openingBalance).trim();

    if (!name) {
      setError("Account name is required.");
      return;
    }

    if (!/^-?\d{1,12}(\.\d{1,2})?$/.test(balance)) {
      setError(
        "Enter a valid opening balance with maximum 2 decimal places."
      );
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.openingDate)) {
      setError("Please select a valid opening date.");
      return;
    }

    const selectedDate = new Date(
      `${form.openingDate}T00:00:00.000Z`
    );

    if (
      Number.isNaN(selectedDate.getTime()) ||
      selectedDate.toISOString().slice(0, 10) !== form.openingDate
    ) {
      setError("Invalid calendar date.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      let url = "/api/accounts";
      let method = "POST";
      let body;

      if (editingAccount) {
        url = `/api/accounts/${encodeURIComponent(editingAccount.id)}`;
        method = "PATCH";

        const changes = {};

        if (name !== editingAccount.name) {
          changes.name = name;
        }

        if (
          normalizeMoney(balance) !==
          normalizeMoney(editingAccount.openingBalance)
        ) {
          changes.openingBalance = balance;
        }

        if (
          form.openingDate !==
          dateInputValue(editingAccount.openingDate)
        ) {
          changes.openingDate = form.openingDate;
        }

        if (Object.keys(changes).length === 0) {
          setShowForm(false);
          setEditingAccount(null);
          setForm(initialForm);
          return;
        }

        body = changes;
      } else {
        body = {
          name,
          accountType: form.accountType,
          openingBalance: balance,
          openingDate: form.openingDate,
          isActive: true,
        };
      }

      const response = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Account operation failed"
        );
      }

      const wasEditing = Boolean(editingAccount);

      setShowForm(false);
      setEditingAccount(null);
      setForm(initialForm);

      await loadAccounts();

      setSuccess(
        wasEditing
          ? "Account updated successfully."
          : "New account created successfully."
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  // ==================================================
  // ACCOUNT STATUS / VERIFICATION
  // ==================================================

  async function updateAccount(account, changes, successMessage) {
    setBusyId(account.id);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `/api/accounts/${encodeURIComponent(account.id)}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(changes),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Account update failed"
        );
      }

      await loadAccounts();
      setSuccess(successMessage);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function verifyAccount(account) {
    const confirmed = window.confirm(
      `Have you independently checked the opening balance of ${account.name} (${formatMoney(account.openingBalance)}) against a reliable financial record?`
    );

    if (!confirmed) return;

    await updateAccount(
      account,
      { openingBalanceVerified: true },
      "Opening balance verified successfully."
    );
  }

  async function toggleAccount(account) {
    const action = account.isActive
      ? "Deactivate"
      : "Activate";

    const confirmed = window.confirm(
      `${action} account "${account.name}"?`
    );

    if (!confirmed) return;

    await updateAccount(
      account,
      { isActive: !account.isActive },
      `Account ${action.toLowerCase()}d successfully.`
    );
  }

  // ==================================================
  // STATISTICS
  // ==================================================

  const activeAccounts = useMemo(
    () => accounts.filter((a) => a.isActive),
    [accounts]
  );

  const cashAccounts = useMemo(
    () => accounts.filter((a) => a.accountType === "CASH"),
    [accounts]
  );

  const bankAccounts = useMemo(
    () => accounts.filter((a) => a.accountType === "BANK"),
    [accounts]
  );

  const activeCount = activeAccounts.length;

  const inactiveCount = accounts.length - activeCount;

  const unverifiedCount = accounts.filter(
    (a) => !a.openingBalanceVerified
  ).length;

  // ==================================================
  // SEARCH & FILTER
  // ==================================================

  const filteredAccounts = useMemo(() => {
    return accounts.filter((account) => {
      const query = search.toLowerCase().trim();

      const matchesSearch =
        account.name.toLowerCase().includes(query) ||
        account.accountType.toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" && account.isActive) ||
        (statusFilter === "INACTIVE" && !account.isActive);

      return matchesSearch && matchesStatus;
    });
  }, [accounts, search, statusFilter]);

  // ==================================================
  // REUSABLE ACCOUNT ACTIONS
  // ==================================================

  function AccountActions({ account }) {
    const busy = busyId === account.id;

    return (
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => openEditForm(account)}
          className="h-9 rounded-lg border-slate-200 text-xs"
        >
          <Pencil size={14} className="mr-1.5" />
          Edit
        </Button>

        {!account.openingBalanceVerified && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => verifyAccount(account)}
            className="h-9 rounded-lg border-emerald-200 text-xs text-emerald-700 hover:bg-emerald-50"
          >
            <ShieldCheck size={14} className="mr-1.5" />
            Verify
          </Button>
        )}

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => toggleAccount(account)}
          className="h-9 rounded-lg border-slate-200 text-xs text-slate-600"
        >
          {busy ? (
            <RefreshCw size={14} className="mr-1.5 animate-spin" />
          ) : (
            <Power size={14} className="mr-1.5" />
          )}

          {account.isActive ? "Deactivate" : "Activate"}
        </Button>
      </div>
    );
  }

  // ==================================================
  // ACCOUNT CARD
  // ==================================================

  function AccountCard({ account }) {
    const isCash = account.accountType === "CASH";

    return (
      <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${
                isCash
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-blue-50 text-blue-700"
              }`}
            >
              {isCash ? (
                <Banknote size={23} />
              ) : (
                <Landmark size={23} />
              )}
            </div>

            <div className="min-w-0">
              <h3 className="truncate text-sm font-bold text-slate-900">
                {account.name}
              </h3>

              <p className="mt-1 text-[11px] text-slate-400">
                {isCash ? "Cash Account" : "Bank Account"}
              </p>
            </div>
          </div>

          <span
            className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${
              account.isActive
                ? "bg-emerald-50 text-emerald-700"
                : "bg-slate-100 text-slate-500"
            }`}
          >
            {account.isActive ? "Active" : "Inactive"}
          </span>
        </div>

        <div className="mt-5 rounded-xl bg-slate-50 p-4">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Opening Balance
          </p>

          <p className="mt-2 text-xl font-bold tabular-nums text-slate-900">
            {formatMoney(account.openingBalance)}
          </p>

          <p className="mt-2 text-[11px] text-slate-500">
            Opening date: {formatDate(account.openingDate)}
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          {account.openingBalanceVerified ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <CheckCircle2 size={15} />
              Verified
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
              <AlertTriangle size={15} />
              Unverified
            </span>
          )}

          <span className="text-[10px] text-slate-400">
            ID: {account.id.slice(0, 10)}...
          </span>
        </div>

        <div className="mt-4 border-t border-slate-100 pt-4">
          <AccountActions account={account} />
        </div>
      </article>
    );
  }

  // ==================================================
  // MAIN UI
  // ==================================================

  return (
    <main className="min-h-full bg-transparent text-slate-900">
      <div className="mx-auto max-w-[1600px] space-y-6">

        {/* HEADER */}

        <section className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-7">
          <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-indigo-50 blur-3xl" />

          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-indigo-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.15em] text-indigo-700">
                <Wallet size={13} />
                Financial workspace
              </div>

              <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
                Account Management
              </h1>

              <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">
                Manage your cash and bank accounts, opening balances and verification status.
              </p>
            </div>

            <Button
              type="button"
              onClick={openCreateForm}
              className="h-11 rounded-xl bg-indigo-600 px-5 font-semibold text-white shadow-sm hover:bg-indigo-700"
            >
              <Plus size={17} className="mr-2" />
              Add New Account
            </Button>
          </div>
        </section>

        {/* ALERTS */}

        {error && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            <span>{error}</span>

            <button
              type="button"
              onClick={() => setError("")}
              aria-label="Dismiss error"
            >
              <X size={17} />
            </button>
          </div>
        )}

        {success && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 size={17} />
              {success}
            </span>

            <button
              type="button"
              onClick={() => setSuccess("")}
              aria-label="Dismiss success message"
            >
              <X size={17} />
            </button>
          </div>
        )}

        {/* SUMMARY */}

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">

          <SummaryCard
            label="Total Accounts"
            value={accounts.length}
            description="All registered accounts"
            icon={Users}
            color="indigo"
          />

          <SummaryCard
            label="Cash Accounts"
            value={cashAccounts.length}
            description="Registered cash accounts"
            icon={Banknote}
            color="emerald"
          />

          <SummaryCard
            label="Bank Accounts"
            value={bankAccounts.length}
            description="Registered bank accounts"
            icon={Landmark}
            color="blue"
          />

          <SummaryCard
            label="Unverified Balances"
            value={unverifiedCount}
            description="Require independent verification"
            icon={ShieldCheck}
            color="amber"
          />

        </section>

        {/* ACCOUNT DIRECTORY */}

        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">

          {/* SECTION HEADER */}

          <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">

            <div>
              <h2 className="text-lg font-bold text-slate-950">
                All Accounts
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                Search and manage your registered accounts.
              </p>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">

              <div className="relative min-w-0 sm:w-64">
                <Search
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />

                <Input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search account..."
                  className="h-10 rounded-xl border-slate-200 bg-slate-50 pl-9 text-sm shadow-none"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter accounts by status"
                className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-50"
              >
                <option value="ALL">All Accounts</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>

              <Button
                type="button"
                variant="outline"
                onClick={loadAccounts}
                disabled={loading}
                className="h-10 rounded-xl border-slate-200"
              >
                <RefreshCw
                  size={15}
                  className={`mr-2 ${loading ? "animate-spin" : ""}`}
                />
                Refresh
              </Button>

            </div>
          </div>

          {/* DIRECTORY INFO */}

          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-3">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Account Directory
            </span>

            <span className="text-xs font-semibold text-slate-600">
              Showing {filteredAccounts.length} of {accounts.length}
            </span>
          </div>

          {/* LOADING */}

          {loading ? (
            <div className="flex min-h-64 flex-col items-center justify-center gap-3">
              <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-slate-200 border-t-indigo-600" />

              <p className="text-xs text-slate-400">
                Loading account information...
              </p>
            </div>
          ) : filteredAccounts.length === 0 ? (

            /* EMPTY STATE */

            <div className="flex min-h-64 flex-col items-center justify-center px-5 py-14 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                <Wallet size={25} />
              </div>

              <h3 className="text-base font-bold text-slate-800">
                {accounts.length === 0
                  ? "No accounts available"
                  : "No matching accounts"}
              </h3>

              <p className="mt-2 max-w-sm text-xs leading-5 text-slate-500">
                {accounts.length === 0
                  ? "Create your first cash or bank account to get started."
                  : "Try another search term or status filter."}
              </p>

              {accounts.length === 0 && (
                <Button
                  type="button"
                  onClick={openCreateForm}
                  className="mt-5 rounded-xl bg-indigo-600"
                >
                  <Plus size={16} className="mr-2" />
                  Create First Account
                </Button>
              )}
            </div>

          ) : (
            <>
              {/* DESKTOP TABLE */}

              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full min-w-[1000px] text-left">

                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/80 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <th className="px-6 py-4">Account</th>
                      <th className="px-5 py-4">Type</th>
                      <th className="px-5 py-4">Opening Date</th>
                      <th className="px-5 py-4">Opening Balance</th>
                      <th className="px-5 py-4">Verification</th>
                      <th className="px-5 py-4">Status</th>
                      <th className="px-5 py-4 text-right">Actions</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">

                    {filteredAccounts.map((account) => {
                      const isCash = account.accountType === "CASH";

                      return (
                        <tr
                          key={account.id}
                          className="transition-colors hover:bg-slate-50/70"
                        >

                          <td className="px-6 py-5">
                            <div className="flex items-center gap-3">
                              <div
                                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                                  isCash
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-blue-50 text-blue-700"
                                }`}
                              >
                                {isCash ? (
                                  <Banknote size={19} />
                                ) : (
                                  <Landmark size={19} />
                                )}
                              </div>

                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-900">
                                  {account.name}
                                </p>

                                <p className="mt-1 text-[10px] text-slate-400">
                                  ID: {account.id.slice(0, 12)}...
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="px-5 py-5">
                            <span
                              className={`rounded-lg px-3 py-1.5 text-[10px] font-bold ${
                                isCash
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-blue-50 text-blue-700"
                              }`}
                            >
                              {account.accountType}
                            </span>
                          </td>

                          <td className="whitespace-nowrap px-5 py-5 text-xs text-slate-600">
                            {formatDate(account.openingDate)}
                          </td>

                          <td className="whitespace-nowrap px-5 py-5">
                            <p className="text-sm font-bold tabular-nums text-slate-900">
                              {formatMoney(account.openingBalance)}
                            </p>
                          </td>

                          <td className="px-5 py-5">
                            {account.openingBalanceVerified ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-[10px] font-semibold text-emerald-700">
                                <CheckCircle2 size={13} />
                                Verified
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-[10px] font-semibold text-amber-700">
                                <AlertTriangle size={13} />
                                Unverified
                              </span>
                            )}
                          </td>

                          <td className="px-5 py-5">
                            <span
                              className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[10px] font-semibold ${
                                account.isActive
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-slate-100 text-slate-500"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  account.isActive
                                    ? "bg-emerald-500"
                                    : "bg-slate-400"
                                }`}
                              />
                              {account.isActive ? "Active" : "Inactive"}
                            </span>
                          </td>

                          <td className="px-5 py-5">
                            <div className="flex justify-end">
                              <AccountActions account={account} />
                            </div>
                          </td>

                        </tr>
                      );
                    })}

                  </tbody>
                </table>
              </div>

              {/* MOBILE / TABLET CARDS */}

              <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:hidden">
                {filteredAccounts.map((account) => (
                  <AccountCard
                    key={account.id}
                    account={account}
                  />
                ))}
              </div>
            </>
          )}

          {/* DIRECTORY FOOTER */}

          <div className="flex flex-col gap-1 border-t border-slate-100 bg-slate-50/60 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] text-slate-400">
              XO Cashbook Account Management
            </p>

            <p className="text-[11px] text-slate-400">
              {activeCount} active · {inactiveCount} inactive
            </p>
          </div>

        </section>

      </div>

      {/* ==================================================
          CREATE / EDIT DIALOG
      ================================================== */}

      {showForm && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/55 p-3 backdrop-blur-sm sm:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              closeForm();
            }
          }}
        >

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-form-title"
            className="my-auto w-full max-w-2xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
          >

            {/* DIALOG HEADER */}

            <div className="flex items-start justify-between border-b border-slate-100 px-5 py-5 sm:px-7">

              <div>
                <div className="mb-2 inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.15em] text-indigo-600">
                  <Wallet size={13} />
                  XO Cashbook
                </div>

                <h2
                  id="account-form-title"
                  className="text-xl font-bold text-slate-950"
                >
                  {editingAccount
                    ? "Edit Account"
                    : "Create New Account"}
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  {editingAccount
                    ? "Update your account information."
                    : "Add a new cash or bank account."}
                </p>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={closeForm}
                disabled={saving}
                aria-label="Close form"
                className="rounded-xl text-slate-500"
              >
                <X size={19} />
              </Button>

            </div>

            {/* DIALOG FORM */}

            <form onSubmit={handleSubmit}>

              <div className="max-h-[65vh] space-y-5 overflow-y-auto px-5 py-6 sm:px-7">

                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
                  >
                    {error}
                  </div>
                )}

                {/* ACCOUNT NAME */}

                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-700">
                    Account Name *
                  </label>

                  <Input
                    required
                    autoFocus
                    maxLength={100}
                    value={form.name}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        name: e.target.value,
                      })
                    }
                    placeholder="e.g. Brac Bank XO"
                    className="h-12 rounded-xl border-slate-200"
                  />
                </div>

                {/* ACCOUNT TYPE */}

                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-700">
                    Account Type *
                  </label>

                  <div className="grid grid-cols-2 gap-3">

                    <button
                      type="button"
                      disabled={Boolean(editingAccount)}
                      onClick={() =>
                        setForm({
                          ...form,
                          accountType: "CASH",
                        })
                      }
                      className={`flex items-center gap-3 rounded-xl border p-4 text-left transition ${
                        form.accountType === "CASH"
                          ? "border-emerald-500 bg-emerald-50 ring-2 ring-emerald-100"
                          : "border-slate-200 bg-white hover:bg-slate-50"
                      }`}
                    >
                      <Banknote
                        size={21}
                        className="shrink-0 text-emerald-700"
                      />

                      <span>
                        <span className="block text-sm font-bold text-slate-800">
                          Cash
                        </span>
                        <span className="text-[10px] text-slate-400">
                          Cash account
                        </span>
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(editingAccount)}
                      onClick={() =>
                        setForm({
                          ...form,
                          accountType: "BANK",
                        })
                      }
                      className={`flex items-center gap-3 rounded-xl border p-4 text-left transition ${
                        form.accountType === "BANK"
                          ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100"
                          : "border-slate-200 bg-white hover:bg-slate-50"
                      }`}
                    >
                      <Landmark
                        size={21}
                        className="shrink-0 text-blue-700"
                      />

                      <span>
                        <span className="block text-sm font-bold text-slate-800">
                          Bank
                        </span>
                        <span className="text-[10px] text-slate-400">
                          Bank account
                        </span>
                      </span>
                    </button>

                  </div>

                  {editingAccount && (
                    <p className="mt-2 text-[11px] text-slate-400">
                      Account type cannot be changed through this form.
                    </p>
                  )}
                </div>

                {/* BALANCE & DATE */}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-700">
                      Opening Balance *
                    </label>

                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">
                        {"\u09F3"}
                      </span>

                      <Input
                        required
                        type="number"
                        step="0.01"
                        value={form.openingBalance}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            openingBalance: e.target.value,
                          })
                        }
                        placeholder="0.00"
                        className="h-12 rounded-xl border-slate-200 pl-9 font-semibold tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-700">
                      Opening Date *
                    </label>

                  <DatePicker
                      required
                      value={form.openingDate}
                      onChange={(value) =>
                        setForm({
                          ...form,
                          openingDate: value,
                        })
                      }
                      className="h-12 rounded-xl border-slate-200"
                    />
                  </div>

                </div>

                {/* VERIFICATION NOTICE */}

                <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">

                  <ShieldCheck
                    size={19}
                    className="mt-0.5 shrink-0 text-amber-700"
                  />

                  <div>
                    <p className="text-xs font-bold text-amber-900">
                      Opening Balance Verification
                    </p>

                    <p className="mt-1 text-[11px] leading-5 text-amber-800">
                      The opening balance will remain unverified until it is independently checked against a reliable financial record. You can verify it later from the account list.
                    </p>
                  </div>

                </div>

              </div>

              {/* DIALOG FOOTER */}

              <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-4 sm:flex-row sm:justify-end sm:px-7">

                <Button
                  type="button"
                  variant="outline"
                  onClick={closeForm}
                  disabled={saving}
                  className="h-11 rounded-xl px-5"
                >
                  Cancel
                </Button>

                <Button
                  type="submit"
                  disabled={saving}
                  className="h-11 rounded-xl bg-indigo-600 px-6 font-semibold text-white hover:bg-indigo-700"
                >
                  {saving ? (
                    <>
                      <RefreshCw
                        size={15}
                        className="mr-2 animate-spin"
                      />
                      Please wait...
                    </>
                  ) : (
                    <>
                      <Plus size={16} className="mr-2" />
                      {editingAccount
                        ? "Save Changes"
                        : "Create Account"}
                    </>
                  )}
                </Button>

              </div>

            </form>

          </div>

        </div>
      )}

    </main>
  );
}

// ==================================================
// SUMMARY CARD
// ==================================================

function SummaryCard({
  label,
  value,
  description,
  icon: Icon,
  color,
}) {
  const styles = {
    indigo: {
      icon: "bg-indigo-50 text-indigo-700",
      value: "text-slate-950",
    },
    emerald: {
      icon: "bg-emerald-50 text-emerald-700",
      value: "text-emerald-700",
    },
    blue: {
      icon: "bg-blue-50 text-blue-700",
      value: "text-blue-700",
    },
    amber: {
      icon: "bg-amber-50 text-amber-700",
      value: "text-amber-700",
    },
  };

  const style = styles[color] || styles.indigo;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">

      <div className="flex items-start justify-between gap-3">

        <div>
          <p className="text-xs font-semibold text-slate-500">
            {label}
          </p>

          <p
            className={`mt-3 text-3xl font-bold tracking-tight tabular-nums ${style.value}`}
          >
            {value}
          </p>
        </div>

        <div
          className={`flex h-11 w-11 items-center justify-center rounded-xl ${style.icon}`}
        >
          <Icon size={21} />
        </div>

      </div>

      <p className="mt-3 text-[11px] text-slate-400">
        {description}
      </p>

    </div>
  );
}
