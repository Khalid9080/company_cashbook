
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

const today = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const initialForm = {
  transactionDate: "",
  amount: "",
  accountId: "",
  particularId: "",
  narration: "",
  reference: "",
};

function money(value) {
  return "৳" + Number(value || 0).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDate(value) {
  if (!value) return "—";

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}

export default function TransactionsPage() {
  const [type, setType] = useState("RECEIVED");

  const [accounts, setAccounts] = useState([]);
  const [particulars, setParticulars] = useState([]);
  const [transactions, setTransactions] = useState([]);

  const [form, setForm] = useState(initialForm);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");

  // Date filters
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [appliedFrom, setAppliedFrom] = useState("");
  const [appliedTo, setAppliedTo] = useState("");

  // Edit and Delete modal states
  const [editingTransaction, setEditingTransaction] = useState(null);
  const [deletingTransaction, setDeletingTransaction] = useState(null);
  const [editForm, setEditForm] = useState(initialForm);

  // Load accounts, particulars and transactions
  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({ type });

      if (appliedFrom) params.set("from", appliedFrom);
      if (appliedTo) params.set("to", appliedTo);

      const [accountRes, particularRes, transactionRes] =
        await Promise.all([
          fetch("/api/accounts", { cache: "no-store" }),
          fetch(`/api/particulars?type=${type}`, {
            cache: "no-store",
          }),
          fetch(`/api/transactions?${params.toString()}`, {
            cache: "no-store",
          }),
        ]);

      const [accountData, particularData, transactionData] =
        await Promise.all([
          accountRes.json(),
          particularRes.json(),
          transactionRes.json(),
        ]);

      if (!accountRes.ok || !accountData.success) {
        throw new Error("Unable to load accounts");
      }

      if (!particularRes.ok || !particularData.success) {
        throw new Error("Unable to load particulars");
      }

      if (!transactionRes.ok || !transactionData.success) {
        throw new Error("Unable to load transactions");
      }

      const activeAccounts = accountData.data.filter(
        (a) => a.isActive
      );

      setAccounts(activeAccounts);
      setParticulars(particularData.data);
      setTransactions(transactionData.data);

      setForm((prev) => ({
        ...prev,
        transactionDate: prev.transactionDate || today(),
        accountId: activeAccounts.some(
          (a) => a.id === prev.accountId
        )
          ? prev.accountId
          : activeAccounts[0]?.id || "",
        particularId: particularData.data.some(
          (p) => p.id === prev.particularId
        )
          ? prev.particularId
          : particularData.data[0]?.id || "",
      }));

    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [type, appliedFrom, appliedTo]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Selected account
  const selectedAccount = accounts.find(
    (a) => a.id === form.accountId
  );

  // Include the existing account if it has been deactivated
  const editAccountOptions = useMemo(() => {
    if (
      editingTransaction?.account &&
      !accounts.some((a) => a.id === editingTransaction.accountId)
    ) {
      return [
        {
          ...editingTransaction.account,
          isActive: false,
        },
        ...accounts,
      ];
    }

    return accounts;
  }, [accounts, editingTransaction]);

  // Include the existing particular if it has been deactivated
  const editParticularOptions = useMemo(() => {
    if (
      editingTransaction?.particular &&
      !particulars.some(
        (p) => p.id === editingTransaction.particularId
      )
    ) {
      return [
        {
          ...editingTransaction.particular,
          isActive: false,
        },
        ...particulars,
      ];
    }

    return particulars;
  }, [particulars, editingTransaction]);

  // Change transaction type
  function changeType(nextType) {
    setType(nextType);
    setSearch("");
    setSuccess("");
    setError("");
    setEditingTransaction(null);
    setDeletingTransaction(null);

    setForm((prev) => ({
      ...prev,
      particularId: "",
      amount: "",
      narration: "",
      reference: "",
    }));
  }

  // Create transaction
  async function handleSubmit(e) {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!form.accountId || !form.particularId) {
      setError("Please select an account and particular.");
      return;
    }

    if (
      !/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(form.amount) ||
      Number(form.amount) <= 0
    ) {
      setError("Please enter a valid amount.");
      return;
    }

    if (!form.transactionDate) {
      setError("Please select transaction date.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch("/api/transactions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...form,
          type,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Transaction failed");
      }

      setSuccess(
        type === "RECEIVED"
          ? "Money received successfully!"
          : "Payment recorded successfully!"
      );

      setForm((prev) => ({
        ...prev,
        amount: "",
        narration: "",
        reference: "",
      }));

      await loadData();

    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  // Open Edit Modal
  function openEdit(item) {
    setError("");
    setSuccess("");

    setEditingTransaction(item);

    setEditForm({
      transactionDate: item.transactionDate.slice(0, 10),
      amount: String(item.amount),
      accountId: item.accountId,
      particularId: item.particularId,
      narration: item.narration || "",
      reference: item.reference || "",
    });
  }

  // Save edited transaction
  async function handleEditSubmit(e) {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!editForm.accountId || !editForm.particularId) {
      setError("Please select account and particular.");
      return;
    }

    if (
      !/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(editForm.amount) ||
      Number(editForm.amount) <= 0
    ) {
      setError("Please enter a valid amount.");
      return;
    }

    setUpdating(true);

    try {
      const response = await fetch(
        `/api/transactions/${editingTransaction.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            ...editForm,
            narration: editForm.narration || null,
            reference: editForm.reference || null,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Update failed");
      }

      setEditingTransaction(null);
      setSuccess("Transaction updated successfully.");

      await loadData();

    } catch (err) {
      setError(err.message);
    } finally {
      setUpdating(false);
    }
  }

  // Delete transaction
  async function handleDelete() {
    if (!deletingTransaction) return;

    setDeleting(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `/api/transactions/${deletingTransaction.id}`,
        { method: "DELETE" }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Delete failed");
      }

      setDeletingTransaction(null);
      setSuccess("Transaction deleted successfully.");

      await loadData();

    } catch (err) {
      setError(err.message);
    } finally {
      setDeleting(false);
    }
  }

  // Apply date filters
  function applyDateFilter() {
    setError("");
    setSuccess("");

    if (dateFrom && dateTo && dateFrom > dateTo) {
      setError("Start date cannot be after end date.");
      return;
    }

    setAppliedFrom(dateFrom);
    setAppliedTo(dateTo);
  }

  // Clear date filters
  function clearDateFilter() {
    setDateFrom("");
    setDateTo("");
    setAppliedFrom("");
    setAppliedTo("");
    setError("");
  }

  // Search transactions
  const filteredTransactions = useMemo(() => {
    const query = search.toLowerCase().trim();

    return transactions.filter((item) =>
      [
        item.particular?.name,
        item.account?.name,
        item.narration,
        item.reference,
      ]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(query))
    );
  }, [transactions, search]);

  const selectedTotal = transactions.reduce(
    (sum, item) => sum + Number(item.amount),
    0
  );

  return (
    <main className="min-h-screen bg-[#F5F7FB] px-4 py-7 text-slate-800 sm:px-6 lg:px-8">

      <div className="mx-auto max-w-[1500px]">

        {/* PAGE HEADER */}
        <header className="mb-7 flex flex-wrap items-center justify-between gap-4">

          <div>
            <div className="mb-2 flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#173B73] text-xs font-bold text-white">
                XO
              </div>

              <span className="text-xs font-bold tracking-[0.16em] text-[#173B73]">
                XO CASHBOOK
              </span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Transactions
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Record and manage your daily cash flow.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Active Accounts
            </p>
            <p className="mt-1 text-xl font-bold text-slate-900">
              {accounts.length}
            </p>
          </div>

        </header>

        {/* ALERTS */}
        {error && (
          <div
            role="alert"
            className="mb-5 flex justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <span>{error}</span>
            <button type="button" onClick={() => setError("")}>×</button>
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700"
          >
            ✓ {success}
          </div>
        )}

        {/* TRANSACTION TYPE TABS */}
        <div className="mb-6 flex flex-wrap gap-3">

          <button
            type="button"
            onClick={() => changeType("RECEIVED")}
            className={`flex items-center gap-3 rounded-xl border px-5 py-3 transition ${
              type === "RECEIVED"
                ? "border-emerald-600 bg-emerald-600 text-white shadow-lg shadow-emerald-600/15"
                : "border-slate-200 bg-white text-slate-600 hover:border-emerald-300"
            }`}
          >
            <span className="text-xl">↙</span>
            <span className="text-left">
              <span className="block text-sm font-bold">Received</span>
              <span className="block text-[11px] opacity-75">Money In</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => changeType("PAYMENT")}
            className={`flex items-center gap-3 rounded-xl border px-5 py-3 transition ${
              type === "PAYMENT"
                ? "border-rose-600 bg-rose-600 text-white shadow-lg shadow-rose-600/15"
                : "border-slate-200 bg-white text-slate-600 hover:border-rose-300"
            }`}
          >
            <span className="text-xl">↗</span>
            <span className="text-left">
              <span className="block text-sm font-bold">Payment</span>
              <span className="block text-[11px] opacity-75">Money Out</span>
            </span>
          </button>

        </div>

        {/* SUMMARY */}
        <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Loaded Entries
            </p>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {transactions.length}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Maximum 500 recent records
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Loaded Amount
            </p>
            <p className={`mt-2 text-2xl font-bold ${
              type === "RECEIVED"
                ? "text-emerald-600"
                : "text-rose-600"
            }`}>
              {money(selectedTotal)}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Sum of loaded records only
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Available Particulars
            </p>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {particulars.length}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Active {type.toLowerCase()} categories
            </p>
          </div>

        </section>

        {/* MAIN CONTENT */}
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">

          {/* ENTRY FORM */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:col-span-4">

            <div className={`border-b px-6 py-5 ${
              type === "RECEIVED"
                ? "border-emerald-100 bg-emerald-50/50"
                : "border-rose-100 bg-rose-50/50"
            }`}>

              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                New Entry
              </p>

              <h2 className="mt-1 text-xl font-bold text-slate-900">
                {type === "RECEIVED"
                  ? "Record Money Received"
                  : "Record Payment"}
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                Complete the details below.
              </p>

            </div>

            <form onSubmit={handleSubmit} className="space-y-5 p-6">

              {/* DATE */}
              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Transaction Date *
                </label>

                <input
                  type="date"
                  required
                  value={form.transactionDate}
                  onChange={(e) =>
                    setForm({ ...form, transactionDate: e.target.value })
                  }
                  min={selectedAccount?.openingDate?.slice(0, 10)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-50"
                />
              </div>

              {/* ACCOUNT */}
              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Select Account *
                </label>

                <select
                  required
                  value={form.accountId}
                  onChange={(e) =>
                    setForm({ ...form, accountId: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
                >
                  <option value="">Choose an account</option>

                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name} ({account.accountType})
                    </option>
                  ))}
                </select>
              </div>

              {/* OPENING BALANCE NOTICE */}
              {selectedAccount && !selectedAccount.openingBalanceVerified && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 text-xs leading-5 text-amber-800">
                  <strong>Opening balance unverified.</strong>
                  Please verify the starting balance before relying on final balance reports.
                </div>
              )}

              {/* PARTICULAR */}
              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Particular *
                </label>

                <select
                  required
                  value={form.particularId}
                  onChange={(e) =>
                    setForm({ ...form, particularId: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
                >
                  <option value="">Choose a particular</option>

                  {particulars.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* AMOUNT */}
              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Amount (BDT) *
                </label>

                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-bold text-slate-400">
                    ৳
                  </span>

                  <input
                    type="number"
                    required
                    min="0.01"
                    max="999999999999.99"
                    step="0.01"
                    value={form.amount}
                    onChange={(e) =>
                      setForm({ ...form, amount: e.target.value })
                    }
                    placeholder="0.00"
                    className={`w-full rounded-xl border border-slate-200 bg-slate-50 py-4 pl-10 pr-4 text-2xl font-bold outline-none transition focus:bg-white focus:ring-4 ${
                      type === "RECEIVED"
                        ? "focus:border-emerald-500 focus:ring-emerald-50"
                        : "focus:border-rose-500 focus:ring-rose-50"
                    }`}
                  />
                </div>
              </div>

              {/* NARRATION */}
              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Narration
                </label>

                <textarea
                  rows={2}
                  maxLength={500}
                  value={form.narration}
                  onChange={(e) =>
                    setForm({ ...form, narration: e.target.value })
                  }
                  placeholder="Write transaction details..."
                  className="w-full resize-y rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
                />
              </div>

              {/* REFERENCE */}
              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Reference (Optional)
                </label>

                <input
                  maxLength={100}
                  value={form.reference}
                  onChange={(e) =>
                    setForm({ ...form, reference: e.target.value })
                  }
                  placeholder="Invoice / Voucher / Reference"
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
                />
              </div>

              {/* SUBMIT */}
              <button
                type="submit"
                disabled={
                  saving ||
                  loading ||
                  !accounts.length ||
                  !particulars.length
                }
                className={`w-full rounded-xl px-5 py-4 text-sm font-bold text-white shadow-lg transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 ${
                  type === "RECEIVED"
                    ? "bg-emerald-600 shadow-emerald-600/20 hover:bg-emerald-700"
                    : "bg-rose-600 shadow-rose-600/20 hover:bg-rose-700"
                }`}
              >
                {saving
                  ? "Saving Transaction..."
                  : type === "RECEIVED"
                    ? "+ Record Received"
                    : "+ Record Payment"}
              </button>

              {!accounts.length && !loading && (
                <p className="text-center text-xs text-red-600">
                  No active accounts available.
                </p>
              )}

              {!particulars.length && !loading && (
                <p className="text-center text-xs text-red-600">
                  No active particulars available for this type.
                </p>
              )}

            </form>
          </section>

          {/* RECENT TRANSACTIONS */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:col-span-8">

            <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:p-6">

              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Recent Transactions
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  Your latest {type.toLowerCase()} records.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search transactions..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-blue-400 focus:bg-white sm:w-52"
                />

                <button
                  type="button"
                  onClick={loadData}
                  disabled={loading}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  ↻ Refresh
                </button>
              </div>

            </div>

            {/* DATE FILTER */}
            <div className="grid grid-cols-1 gap-3 border-b border-slate-100 bg-slate-50/60 p-5 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto_auto] lg:items-end">

              <div>
                <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  From Date
                </label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  To Date
                </label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <button
                type="button"
                onClick={applyDateFilter}
                className="rounded-lg bg-[#173B73] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#102D59]"
              >
                Apply Filter
              </button>

              <button
                type="button"
                onClick={clearDateFilter}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100"
              >
                Clear
              </button>

            </div>

            {/* TABLE */}
            {loading ? (

              <div className="flex min-h-64 items-center justify-center">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-blue-600" />
              </div>

            ) : filteredTransactions.length === 0 ? (

              <div className="flex min-h-72 flex-col items-center justify-center px-5 text-center">

                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-2xl text-slate-400">
                  ▤
                </div>

                <h3 className="font-semibold text-slate-800">
                  No transactions found
                </h3>

                <p className="mt-2 max-w-xs text-xs leading-5 text-slate-500">
                  {transactions.length === 0
                    ? "Your transaction history will appear here after your first entry."
                    : "Try another search or date range."}
                </p>

              </div>

            ) : (

              <div className="overflow-x-auto">

                <table className="w-full min-w-[900px] text-left">

                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-5 py-4">Date</th>
                      <th className="px-5 py-4">Particular</th>
                      <th className="px-5 py-4">Account</th>
                      <th className="px-5 py-4">Narration</th>
                      <th className="px-5 py-4 text-right">Amount</th>
                      <th className="px-5 py-4 text-center">Actions</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">

                    {filteredTransactions.map((item) => (

                      <tr
                        key={item.id}
                        className="transition hover:bg-slate-50"
                      >

                        <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-500">
                          {formatDate(item.transactionDate)}
                        </td>

                        <td className="px-5 py-4">
                          <p className="text-sm font-semibold text-slate-800">
                            {item.particular?.name}
                          </p>
                          <p className="mt-1 text-[10px] text-slate-400">
                            {item.reference || "No reference"}
                          </p>
                        </td>

                        <td className="px-5 py-4">
                          <p className="text-xs font-medium text-slate-700">
                            {item.account?.name}
                          </p>
                          <p className="mt-1 text-[10px] text-slate-400">
                            {item.account?.accountType}
                          </p>
                        </td>

                        <td className="max-w-40 px-5 py-4">
                          <p className="truncate text-xs text-slate-500">
                            {item.narration || "—"}
                          </p>
                        </td>

                        <td className={`whitespace-nowrap px-5 py-4 text-right text-sm font-bold tabular-nums ${
                          type === "RECEIVED"
                            ? "text-emerald-600"
                            : "text-rose-600"
                        }`}>
                          {type === "RECEIVED" ? "+" : "−"}
                          {money(item.amount)}
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex items-center justify-center gap-2">

                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              onClick={() => setDeletingTransaction(item)}
                              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-100"
                            >
                              Delete
                            </button>

                          </div>
                        </td>

                      </tr>

                    ))}

                  </tbody>

                </table>

              </div>
            )}

            <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <p className="text-xs text-slate-400">
                Showing up to 500 latest records. Full reporting will be developed separately.
              </p>
            </div>

          </section>

        </div>

        {/* FOOTER */}
        <footer className="mt-7 flex flex-wrap justify-between gap-2 text-xs text-slate-400">
          <span>XO Cashbook · Transaction Management</span>
          <span>Personal Financial Management</span>
        </footer>

      </div>

      {/* EDIT MODAL */}
      {editingTransaction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-transaction-title"
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >

            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-blue-600">
                  Update Record
                </p>
                <h2 id="edit-transaction-title" className="mt-1 text-xl font-bold text-slate-900">
                  Edit Transaction
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setEditingTransaction(null)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-xl text-slate-500 hover:bg-slate-200"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4 p-6">

              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Transaction Date *
                </label>
                <input
                  type="date"
                  required
                  value={editForm.transactionDate}
                  onChange={(e) => setEditForm({
                    ...editForm,
                    transactionDate: e.target.value,
                  })}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Account *
                </label>
                <select
                  required
                  value={editForm.accountId}
                  onChange={(e) => setEditForm({
                    ...editForm,
                    accountId: e.target.value,
                  })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500"
                >
                  {editAccountOptions.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name}
                      {account.isActive === false ? " (Inactive - existing)" : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Particular *
                </label>
                <select
                  required
                  value={editForm.particularId}
                  onChange={(e) => setEditForm({
                    ...editForm,
                    particularId: e.target.value,
                  })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500"
                >
                  {editParticularOptions.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                      {item.isActive === false ? " (Inactive - existing)" : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Amount (BDT) *
                </label>
                <input
                  type="number"
                  required
                  min="0.01"
                  max="999999999999.99"
                  step="0.01"
                  value={editForm.amount}
                  onChange={(e) => setEditForm({
                    ...editForm,
                    amount: e.target.value,
                  })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-lg font-bold outline-none focus:border-blue-500 focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Narration
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={editForm.narration}
                  onChange={(e) => setEditForm({
                    ...editForm,
                    narration: e.target.value,
                  })}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Reference
                </label>
                <input
                  maxLength={100}
                  value={editForm.reference}
                  onChange={(e) => setEditForm({
                    ...editForm,
                    reference: e.target.value,
                  })}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={updating}
                  onClick={() => setEditingTransaction(null)}
                  className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={updating}
                  className="rounded-xl bg-[#173B73] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-blue-900/10 hover:bg-[#102D59] disabled:opacity-50"
                >
                  {updating ? "Updating..." : "Save Changes"}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deletingTransaction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-transaction-title"
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >

            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-xl text-red-600">
              !
            </div>

            <h2 id="delete-transaction-title" className="text-lg font-bold text-slate-900">
              Delete Transaction?
            </h2>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              Are you sure you want to permanently delete this transaction?
              This action cannot be undone.
            </p>

            <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-4">
              <div className="flex justify-between gap-3 text-sm">
                <span className="text-slate-500">Particular</span>
                <span className="text-right font-semibold text-slate-800">
                  {deletingTransaction.particular?.name}
                </span>
              </div>

              <div className="mt-3 flex justify-between gap-3 text-sm">
                <span className="text-slate-500">Date</span>
                <span className="font-medium text-slate-800">
                  {formatDate(deletingTransaction.transactionDate)}
                </span>
              </div>

              <div className="mt-3 flex justify-between gap-3 text-sm">
                <span className="text-slate-500">Amount</span>
                <span className="font-bold text-slate-900">
                  {money(deletingTransaction.amount)}
                </span>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeletingTransaction(null)}
                className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="rounded-xl bg-red-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-red-600/15 hover:bg-red-700 disabled:opacity-50"
              >
                {deleting ? "Deleting..." : "Yes, Delete"}
              </button>
            </div>

          </div>
        </div>
      )}

    </main>
  );
}
