
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

const initialForm = {
  name: "",
  accountType: "CASH",
  openingBalance: "0.00",
  openingDate: "",
};

function formatMoney(value) {
  return "৳ " + Number(value || 0).toLocaleString("en-BD", {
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
  const match = String(value).trim().match(/^(-?)(\d+)(?:\.(\d{0,2}))?$/);

  if (!match) return String(value);

  const whole = match[2].replace(/^0+(?=\d)/, "") || "0";
  const fraction = (match[3] || "").padEnd(2, "0").replace(/0+$/, "");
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

  // Fetch all accounts
  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/accounts", {
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Failed to load accounts");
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

  // Open create modal
  function openCreateForm() {
    setEditingAccount(null);
    setForm(initialForm);
    setError("");
    setSuccess("");
    setShowForm(true);
  }

  // Open edit modal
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
    setShowForm(false);
    setEditingAccount(null);
    setForm(initialForm);
    setError("");
  }

  // Create or update account
  async function handleSubmit(e) {
    e.preventDefault();

    const name = form.name.trim();
    const balance = String(form.openingBalance).trim();

    if (!name) {
      setError("Account name is required.");
      return;
    }

    if (!/^-?\d{1,12}(\.\d{1,2})?$/.test(balance)) {
      setError("Enter a valid opening balance with maximum 2 decimal places.");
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
          closeForm();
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
        throw new Error(result.message || "Account operation failed");
      }

      closeForm();
      await loadAccounts();

      setSuccess(
        editingAccount
          ? "Account updated successfully."
          : "New account created successfully."
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  // Update account status or verification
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
        throw new Error(result.message || "Account update failed");
      }

      await loadAccounts();
      setSuccess(successMessage);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  // Verify opening balance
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

  // Activate or deactivate
  async function toggleAccount(account) {
    const action = account.isActive ? "Deactivate" : "Activate";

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

  // Dashboard statistics
  const activeCount = accounts.filter((a) => a.isActive).length;

  const inactiveCount = accounts.filter((a) => !a.isActive).length;

  const unverifiedCount = accounts.filter(
    (a) => !a.openingBalanceVerified
  ).length;

  // Search and filtering
  const filteredAccounts = useMemo(() => {
    return accounts.filter((account) => {
      const matchesSearch =
        account.name.toLowerCase().includes(search.toLowerCase()) ||
        account.accountType.toLowerCase().includes(search.toLowerCase());

      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" && account.isActive) ||
        (statusFilter === "INACTIVE" && !account.isActive);

      return matchesSearch && matchesStatus;
    });
  }, [accounts, search, statusFilter]);

  return (
    <main className="min-h-screen bg-[#f5f7fb] px-4 py-7 text-slate-800 sm:px-6 lg:px-8">

      <div className="mx-auto max-w-7xl">

        {/* HEADER */}
        <header className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-center">

          <div>
            <div className="mb-2 flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white">
                XO
              </span>

              <span className="text-xs font-bold tracking-[0.16em] text-blue-700">
                XO CASHBOOK
              </span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Account Management
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Manage your cash and bank accounts in one place.
            </p>
          </div>

          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 active:scale-[0.98]"
          >
            <span className="text-lg leading-none">+</span>
            Add New Account
          </button>

        </header>

        {/* ALERTS */}
        {error && (
          <div
            role="alert"
            className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <span>{error}</span>

            <button
              type="button"
              onClick={() => setError("")}
              className="font-bold"
            >
              ×
            </button>
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700"
          >
            <span>✓ {success}</span>

            <button
              type="button"
              onClick={() => setSuccess("")}
              className="font-bold"
            >
              ×
            </button>
          </div>
        )}

        {/* SUMMARY CARDS */}
        <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

          <SummaryCard
            label="Total Accounts"
            value={accounts.length}
            icon="▤"
            color="blue"
            description="All registered accounts"
          />

          <SummaryCard
            label="Active Accounts"
            value={activeCount}
            icon="✓"
            color="green"
            description="Currently active accounts"
          />

          <SummaryCard
            label="Unverified Balances"
            value={unverifiedCount}
            icon="!"
            color="amber"
            description="Require balance verification"
          />

          <SummaryCard
            label="Inactive Accounts"
            value={inactiveCount}
            icon="—"
            color="slate"
            description="Currently deactivated"
          />

        </section>

        {/* ACCOUNT DIRECTORY */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

          {/* TABLE HEADER */}
          <div className="flex flex-col gap-4 border-b border-slate-200 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">

            <div>
              <h2 className="text-lg font-bold text-slate-900">
                All Accounts
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                View and manage your registered accounts.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">

              {/* SEARCH */}
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                  ⌕
                </span>

                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search account..."
                  aria-label="Search accounts"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50 sm:w-56"
                />
              </div>

              {/* STATUS FILTER */}
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter accounts by status"
                className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
              >
                <option value="ALL">All Accounts</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>

            </div>
          </div>

          {/* ACCOUNT COUNT */}
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-3">
            <span className="text-xs font-medium text-slate-500">
              ACCOUNT DIRECTORY
            </span>

            <span className="text-xs font-semibold text-slate-600">
              Showing {filteredAccounts.length} of {accounts.length}
            </span>
          </div>

          {/* LOADING */}
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-20">
              <div className="h-9 w-9 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" />

              <p className="text-sm text-slate-500">
                Loading account information...
              </p>
            </div>

          ) : filteredAccounts.length === 0 ? (

            /* EMPTY STATE */
            <div className="flex flex-col items-center justify-center px-5 py-16 text-center">

              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-2xl text-slate-400">
                ▤
              </div>

              <h3 className="text-base font-semibold text-slate-800">
                {accounts.length === 0
                  ? "No accounts available"
                  : "No matching accounts"}
              </h3>

              <p className="mt-2 max-w-sm text-sm text-slate-500">
                {accounts.length === 0
                  ? "Add your first cash or bank account to get started."
                  : "Try changing your search or account status filter."}
              </p>

              {accounts.length === 0 && (
                <button
                  type="button"
                  onClick={openCreateForm}
                  className="mt-5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  + Create First Account
                </button>
              )}

            </div>

          ) : (

            /* TABLE */
            <div className="overflow-x-auto">

              <table className="w-full min-w-[1050px] text-left">

                <thead>
                  <tr className="border-b border-slate-100 bg-white text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-6 py-4">Account Name</th>
                    <th className="px-5 py-4">Type</th>
                    <th className="px-5 py-4">Opening Date</th>
                    <th className="px-5 py-4">Opening Balance</th>
                    <th className="px-5 py-4">Verification</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4 text-right">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">

                  {filteredAccounts.map((account) => (

                    <tr
                      key={account.id}
                      className="transition hover:bg-slate-50/80"
                    >

                      {/* ACCOUNT */}
                      <td className="px-6 py-5">

                        <div className="flex items-center gap-3">

                          <div className={
                            account.accountType === "CASH"
                              ? "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 font-bold text-emerald-700"
                              : "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 font-bold text-blue-700"
                          }>
                            {account.accountType === "CASH" ? "C" : "B"}
                          </div>

                          <div>
                            <p className="text-sm font-semibold text-slate-900">
                              {account.name}
                            </p>

                            <p className="mt-1 text-xs text-slate-400">
                              Account ID: {account.id.slice(0, 12)}...
                            </p>
                          </div>

                        </div>

                      </td>

                      {/* TYPE */}
                      <td className="px-5 py-5">
                        <span className={
                          account.accountType === "CASH"
                            ? "inline-flex rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700"
                            : "inline-flex rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700"
                        }>
                          {account.accountType}
                        </span>
                      </td>

                      {/* OPENING DATE */}
                      <td className="whitespace-nowrap px-5 py-5 text-sm text-slate-600">
                        {formatDate(account.openingDate)}
                      </td>

                      {/* OPENING BALANCE */}
                      <td className="whitespace-nowrap px-5 py-5">
                        <p className="text-sm font-bold tabular-nums text-slate-900">
                          {formatMoney(account.openingBalance)}
                        </p>

                        <p className="mt-1 text-[11px] text-slate-400">
                          Opening balance
                        </p>
                      </td>

                      {/* VERIFICATION */}
                      <td className="px-5 py-5">

                        {account.openingBalanceVerified ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-green-50 px-3 py-1.5 text-xs font-semibold text-green-700">
                            <span>✓</span>
                            Verified
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700">
                            <span>!</span>
                            Unverified
                          </span>
                        )}

                      </td>

                      {/* STATUS */}
                      <td className="px-5 py-5">

                        <span className={
                          account.isActive
                            ? "inline-flex items-center gap-2 rounded-full bg-green-50 px-3 py-1.5 text-xs font-semibold text-green-700"
                            : "inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600"
                        }>
                          <span className={
                            account.isActive
                              ? "h-1.5 w-1.5 rounded-full bg-green-500"
                              : "h-1.5 w-1.5 rounded-full bg-slate-400"
                          } />

                          {account.isActive ? "Active" : "Inactive"}
                        </span>

                      </td>

                      {/* ACTIONS */}
                      <td className="px-5 py-5">

                        <div className="flex items-center justify-end gap-2">

                          <button
                            type="button"
                            onClick={() => openEditForm(account)}
                            disabled={busyId === account.id}
                            className="rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-50 disabled:opacity-50"
                          >
                            Edit
                          </button>

                          {!account.openingBalanceVerified && (

                            <button
                              type="button"
                              onClick={() => verifyAccount(account)}
                              disabled={busyId === account.id}
                              className="rounded-lg border border-green-200 bg-white px-3 py-2 text-xs font-semibold text-green-700 transition hover:bg-green-50 disabled:opacity-50"
                            >
                              {busyId === account.id ? "..." : "Verify"}
                            </button>

                          )}

                          <button
                            type="button"
                            onClick={() => toggleAccount(account)}
                            disabled={busyId === account.id}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-100 disabled:opacity-50"
                          >
                            {busyId === account.id
                              ? "..."
                              : account.isActive
                                ? "Deactivate"
                                : "Activate"}
                          </button>

                        </div>

                      </td>

                    </tr>

                  ))}

                </tbody>

              </table>

            </div>
          )}

        </section>

        {/* FOOTER */}
        <footer className="mt-6 flex flex-col justify-between gap-2 text-xs text-slate-400 sm:flex-row">
          <p>XO Cashbook · Personal Financial Management</p>
          <p>Account Management Module</p>
        </footer>

      </div>

      {/* ADD / EDIT MODAL */}
      {showForm && (

        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/40 px-4 py-8 backdrop-blur-[3px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !saving) closeForm();
          }}
        >

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-form-title"
            className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >

            {/* MODAL HEADER */}
            <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5 sm:px-7">

              <div>
                <div className="mb-2 text-xs font-bold uppercase tracking-widest text-blue-600">
                  XO CASHBOOK
                </div>

                <h2
                  id="account-form-title"
                  className="text-xl font-bold text-slate-900"
                >
                  {editingAccount ? "Edit Account" : "Create New Account"}
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  {editingAccount
                    ? "Update your account information."
                    : "Enter the details of your new account."}
                </p>
              </div>

              <button
                type="button"
                onClick={closeForm}
                disabled={saving}
                aria-label="Close form"
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-xl text-slate-500 transition hover:bg-slate-200 disabled:opacity-50"
              >
                ×
              </button>

            </div>

            {/* MODAL FORM */}
            <form onSubmit={handleSubmit}>

              <div className="space-y-5 px-6 py-6 sm:px-7">

                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                  >
                    {error}
                  </div>
                )}

                {/* NAME */}
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Account Name <span className="text-red-500">*</span>
                  </label>

                  <input
                    required
                    autoFocus
                    value={form.name}
                    onChange={(e) =>
                      setForm({ ...form, name: e.target.value })
                    }
                    placeholder="e.g. Brac Bank XO"
                    maxLength={100}
                    className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
                  />
                </div>

                {/* TYPE */}
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Account Type <span className="text-red-500">*</span>
                  </label>

                  <select
                    disabled={Boolean(editingAccount)}
                    value={form.accountType}
                    onChange={(e) =>
                      setForm({ ...form, accountType: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                  >
                    <option value="CASH">Cash Account</option>
                    <option value="BANK">Bank Account</option>
                  </select>

                  {editingAccount && (
                    <p className="mt-1.5 text-xs text-slate-400">
                      Account type cannot be changed through this form.
                    </p>
                  )}
                </div>

                {/* BALANCE + DATE */}
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">

                  <div>
                    <label className="mb-2 block text-sm font-semibold text-slate-700">
                      Opening Balance <span className="text-red-500">*</span>
                    </label>

                    <div className="relative">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">
                        ৳
                      </span>

                      <input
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
                        className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-9 pr-4 text-sm font-semibold text-slate-800 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-semibold text-slate-700">
                      Opening Date <span className="text-red-500">*</span>
                    </label>

                    <input
                      required
                      type="date"
                      value={form.openingDate}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          openingDate: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
                    />
                  </div>

                </div>

                {/* VERIFICATION NOTICE */}
                <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">

                  <span className="text-lg text-amber-600">!</span>

                  <div>
                    <p className="text-sm font-semibold text-amber-900">
                      Opening Balance Verification
                    </p>

                    <p className="mt-1 text-xs leading-5 text-amber-800">
                      The opening balance will remain unverified until it is independently checked. You can verify it later from the account list.
                    </p>
                  </div>

                </div>

              </div>

              {/* MODAL FOOTER */}
              <div className="flex flex-col-reverse justify-end gap-3 border-t border-slate-100 bg-slate-50 px-6 py-5 sm:flex-row sm:px-7">

                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving
                    ? "Please wait..."
                    : editingAccount
                      ? "Save Changes"
                      : "Create Account"}
                </button>

              </div>

            </form>

          </div>

        </div>

      )}

    </main>
  );
}

// SUMMARY CARD COMPONENT
function SummaryCard({ label, value, icon, color, description }) {
  const styles = {
    blue: {
      icon: "bg-blue-50 text-blue-700",
      value: "text-slate-900",
    },
    green: {
      icon: "bg-green-50 text-green-700",
      value: "text-green-700",
    },
    amber: {
      icon: "bg-amber-50 text-amber-700",
      value: "text-amber-700",
    },
    slate: {
      icon: "bg-slate-100 text-slate-600",
      value: "text-slate-700",
    },
  };

  const style = styles[color] || styles.blue;

  return (
    <div className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md">

      <div className="flex items-start justify-between">

        <div>
          <p className="text-sm font-medium text-slate-500">
            {label}
          </p>

          <p className={`mt-3 text-3xl font-bold tracking-tight tabular-nums ${style.value}`}>
            {value}
          </p>
        </div>

        <div className={`flex h-11 w-11 items-center justify-center rounded-xl text-lg font-bold ${style.icon}`}>
          {icon}
        </div>

      </div>

      <p className="mt-3 text-xs text-slate-400">
        {description}
      </p>

    </div>
  );
}
