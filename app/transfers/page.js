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
  transferDate: "",
  amount: "",
  fromAccountId: "",
  toAccountId: "",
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

function pickAccounts(accounts, currentFrom = "", currentTo = "") {
  if (!accounts.length) {
    return { fromAccountId: "", toAccountId: "" };
  }

  const validFrom = accounts.some((a) => a.id === currentFrom)
    ? currentFrom
    : accounts[0]?.id || "";

  let validTo = accounts.some((a) => a.id === currentTo)
    ? currentTo
    : accounts.find((a) => a.id !== validFrom)?.id || "";

  if (validFrom === validTo) {
    validTo = accounts.find((a) => a.id !== validFrom)?.id || "";
  }

  return {
    fromAccountId: validFrom,
    toAccountId: validTo,
  };
}

export default function TransfersPage() {
  const [accounts, setAccounts] = useState([]);
  const [transfers, setTransfers] = useState([]);

  const [form, setForm] = useState(initialForm);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");

  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [appliedFrom, setAppliedFrom] = useState("");
  const [appliedTo, setAppliedTo] = useState("");

  const [editingTransfer, setEditingTransfer] = useState(null);
  const [deletingTransfer, setDeletingTransfer] = useState(null);
  const [editForm, setEditForm] = useState(initialForm);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams();
      if (appliedFrom) params.set("from", appliedFrom);
      if (appliedTo) params.set("to", appliedTo);

      const [accountRes, transferRes] = await Promise.all([
        fetch("/api/accounts", { cache: "no-store" }),
        fetch(`/api/transfers?${params.toString()}`, {
          cache: "no-store",
        }),
      ]);

      const [accountData, transferData] = await Promise.all([
        accountRes.json(),
        transferRes.json(),
      ]);

      if (!accountRes.ok || !accountData.success) {
        throw new Error("Unable to load accounts");
      }

      if (!transferRes.ok || !transferData.success) {
        throw new Error("Unable to load transfers");
      }

      const activeAccounts = accountData.data.filter((a) => a.isActive);
      setAccounts(activeAccounts);
      setTransfers(transferData.data);

      setForm((prev) => {
        const picked = pickAccounts(
          activeAccounts,
          prev.fromAccountId,
          prev.toAccountId
        );

        return {
          ...prev,
          transferDate: prev.transferDate || today(),
          fromAccountId: picked.fromAccountId,
          toAccountId: picked.toAccountId,
        };
      });
    } catch (err) {
      setError(err.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  }, [appliedFrom, appliedTo]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const fromAccount = accounts.find((a) => a.id === form.fromAccountId);
  const toAccount = accounts.find((a) => a.id === form.toAccountId);

  const totalLoadedAmount = useMemo(() => {
    return transfers.reduce((sum, item) => sum + Number(item.amount), 0);
  }, [transfers]);

  const filteredTransfers = useMemo(() => {
    const q = search.toLowerCase().trim();

    return transfers.filter((item) =>
      [
        item.fromAccount?.name,
        item.toAccount?.name,
        item.narration,
        item.reference,
      ]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(q))
    );
  }, [transfers, search]);

  const previewRoute = useMemo(() => {
    if (!fromAccount || !toAccount) return "Select both accounts";
    return `${fromAccount.name} → ${toAccount.name}`;
  }, [fromAccount, toAccount]);

  function resetMessages() {
    setError("");
    setSuccess("");
  }

  function handleFormChange(field, value) {
    setForm((prev) => {
      const next = { ...prev, [field]: value };

      if (field === "fromAccountId" && value === prev.toAccountId) {
        next.toAccountId =
          accounts.find((a) => a.id !== value)?.id || "";
      }

      if (field === "toAccountId" && value === prev.fromAccountId) {
        next.fromAccountId =
          accounts.find((a) => a.id !== value)?.id || "";
      }

      return next;
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    resetMessages();

    if (accounts.length < 2) {
      setError("At least two active accounts are required for transfer.");
      return;
    }

    if (!form.fromAccountId || !form.toAccountId) {
      setError("Please select both source and destination accounts.");
      return;
    }

    if (form.fromAccountId === form.toAccountId) {
      setError("Source and destination accounts cannot be the same.");
      return;
    }

    if (
      !/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(form.amount) ||
      Number(form.amount) <= 0
    ) {
      setError("Please enter a valid transfer amount.");
      return;
    }

    if (!form.transferDate) {
      setError("Please select transfer date.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch("/api/transfers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(form),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Transfer failed");
      }

      setSuccess("Transfer recorded successfully.");

      setForm((prev) => ({
        ...prev,
        amount: "",
        narration: "",
        reference: "",
      }));

      await loadData();
    } catch (err) {
      setError(err.message || "Transfer failed");
    } finally {
      setSaving(false);
    }
  }

  function openEdit(item) {
    resetMessages();
    setEditingTransfer(item);
    setEditForm({
      transferDate: item.transferDate.slice(0, 10),
      amount: String(item.amount),
      fromAccountId: item.fromAccountId,
      toAccountId: item.toAccountId,
      narration: item.narration || "",
      reference: item.reference || "",
    });
  }

  const editAccountOptions = useMemo(() => {
    if (!editingTransfer) return accounts;

    const extra = [];

    if (
      editingTransfer.fromAccount &&
      !accounts.some((a) => a.id === editingTransfer.fromAccountId)
    ) {
      extra.push({
        ...editingTransfer.fromAccount,
        isActive: false,
      });
    }

    if (
      editingTransfer.toAccount &&
      !accounts.some((a) => a.id === editingTransfer.toAccountId) &&
      editingTransfer.toAccountId !== editingTransfer.fromAccountId
    ) {
      extra.push({
        ...editingTransfer.toAccount,
        isActive: false,
      });
    }

    return [...extra, ...accounts];
  }, [accounts, editingTransfer]);

  function handleEditChange(field, value) {
    setEditForm((prev) => {
      const next = { ...prev, [field]: value };

      if (field === "fromAccountId" && value === prev.toAccountId) {
        next.toAccountId =
          editAccountOptions.find((a) => a.id !== value)?.id || "";
      }

      if (field === "toAccountId" && value === prev.fromAccountId) {
        next.fromAccountId =
          editAccountOptions.find((a) => a.id !== value)?.id || "";
      }

      return next;
    });
  }

  async function handleEditSubmit(e) {
    e.preventDefault();
    resetMessages();

    if (!editForm.fromAccountId || !editForm.toAccountId) {
      setError("Please select both accounts.");
      return;
    }

    if (editForm.fromAccountId === editForm.toAccountId) {
      setError("Source and destination accounts cannot be the same.");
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
        `/api/transfers/${editingTransfer.id}`,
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

      setEditingTransfer(null);
      setSuccess("Transfer updated successfully.");
      await loadData();
    } catch (err) {
      setError(err.message || "Update failed");
    } finally {
      setUpdating(false);
    }
  }

  async function handleDelete() {
    if (!deletingTransfer) return;

    setDeleting(true);
    resetMessages();

    try {
      const response = await fetch(
        `/api/transfers/${deletingTransfer.id}`,
        { method: "DELETE" }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Delete failed");
      }

      setDeletingTransfer(null);
      setSuccess("Transfer deleted successfully.");
      await loadData();
    } catch (err) {
      setError(err.message || "Delete failed");
    } finally {
      setDeleting(false);
    }
  }

  function applyDateFilter() {
    resetMessages();

    if (dateFrom && dateTo && dateFrom > dateTo) {
      setError("Start date cannot be after end date.");
      return;
    }

    setAppliedFrom(dateFrom);
    setAppliedTo(dateTo);
  }

  function clearDateFilter() {
    setDateFrom("");
    setDateTo("");
    setAppliedFrom("");
    setAppliedTo("");
    setError("");
  }

  return (
    <main className="min-h-screen bg-[#F5F7FB] px-4 py-7 text-slate-800 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1500px]">
        {/* HEADER */}
        <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2653FF] text-xs font-bold text-white shadow-sm">
                ⇄
              </div>
              <span className="text-xs font-bold tracking-[0.16em] text-[#173B73]">
                XO CASHBOOK
              </span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Transfer Management
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Move funds between cash and bank accounts with full control.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Active Accounts
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {accounts.length}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Current Route
              </p>
              <p className="mt-1 max-w-[220px] truncate text-sm font-semibold text-slate-900">
                {previewRoute}
              </p>
            </div>
          </div>
        </header>

        {/* ALERTS */}
        {error && (
          <div className="mb-5 flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{error}</span>
            <button type="button" onClick={() => setError("")}>
              ×
            </button>
          </div>
        )}

        {success && (
          <div className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
            ✓ {success}
          </div>
        )}

        {/* SUMMARY CARDS */}
        <section className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Loaded Transfers
            </p>
            <p className="mt-2 text-3xl font-bold text-slate-900">
              {transfers.length}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Maximum 500 recent records
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Loaded Amount
            </p>
            <p className="mt-2 text-3xl font-bold text-[#2653FF]">
              {money(totalLoadedAmount)}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Sum of loaded transfers only
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              From Account
            </p>
            <p className="mt-2 truncate text-lg font-bold text-slate-900">
              {fromAccount?.name || "Not selected"}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Source of transfer
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              To Account
            </p>
            <p className="mt-2 truncate text-lg font-bold text-slate-900">
              {toAccount?.name || "Not selected"}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Destination of transfer
            </p>
          </div>
        </section>

        {/* MAIN CONTENT */}
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
          {/* FORM PANEL */}
          <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm xl:col-span-4">
            <div className="border-b border-slate-100 bg-gradient-to-r from-blue-50 to-indigo-50 px-6 py-5">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                New Transfer
              </p>
              <h2 className="mt-1 text-2xl font-bold text-slate-900">
                Move Funds Internally
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Record cash-to-bank, bank-to-cash or bank-to-bank transfers.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 p-6">
              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Transfer Date *
                </label>
                <input
                  type="date"
                  required
                  value={form.transferDate}
                  onChange={(e) =>
                    handleFormChange("transferDate", e.target.value)
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-50"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  From Account *
                </label>
                <select
                  required
                  value={form.fromAccountId}
                  onChange={(e) =>
                    handleFormChange("fromAccountId", e.target.value)
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
                >
                  <option value="">Choose source account</option>
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name} ({account.accountType})
                    </option>
                  ))}
                </select>
              </div>

              {fromAccount && !fromAccount.openingBalanceVerified && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-xs leading-5 text-amber-800">
                  <strong>Source opening balance unverified.</strong> Verify
                  this account before relying on final balance reports.
                </div>
              )}

              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  To Account *
                </label>
                <select
                  required
                  value={form.toAccountId}
                  onChange={(e) =>
                    handleFormChange("toAccountId", e.target.value)
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
                >
                  <option value="">Choose destination account</option>
                  {accounts.map((account) => (
                    <option
                      key={account.id}
                      value={account.id}
                      disabled={account.id === form.fromAccountId}
                    >
                      {account.name} ({account.accountType})
                    </option>
                  ))}
                </select>
              </div>

              {toAccount && !toAccount.openingBalanceVerified && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-xs leading-5 text-amber-800">
                  <strong>Destination opening balance unverified.</strong>{" "}
                  Verify this account before relying on final balance reports.
                </div>
              )}

              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Route Preview
                </p>
                <p className="mt-2 text-sm font-semibold text-slate-900">
                  {previewRoute}
                </p>
              </div>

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
                      handleFormChange("amount", e.target.value)
                    }
                    placeholder="0.00"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-4 pl-10 pr-4 text-2xl font-bold outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-50"
                  />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Narration
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={form.narration}
                  onChange={(e) =>
                    handleFormChange("narration", e.target.value)
                  }
                  placeholder="Write transfer details..."
                  className="w-full resize-y rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Reference (Optional)
                </label>
                <input
                  maxLength={100}
                  value={form.reference}
                  onChange={(e) =>
                    handleFormChange("reference", e.target.value)
                  }
                  placeholder="Voucher / Internal Ref / Notes"
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
                />
              </div>

              <button
                type="submit"
                disabled={saving || loading || accounts.length < 2}
                className="w-full rounded-2xl bg-[#2653FF] px-5 py-4 text-sm font-bold text-white shadow-lg shadow-blue-600/20 transition hover:bg-[#1D46E2] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? "Saving Transfer..." : "Record Transfer"}
              </button>

              {accounts.length < 2 && !loading && (
                <p className="text-center text-xs text-red-600">
                  At least two active accounts are required to create a
                  transfer.
                </p>
              )}
            </form>
          </section>

          {/* HISTORY PANEL */}
          <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm xl:col-span-8">
            <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:p-6">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  Transfer History
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  View, search and manage your internal fund transfers.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search transfers..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-blue-400 focus:bg-white sm:w-56"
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

            {/* FILTER BAR */}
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
            ) : filteredTransfers.length === 0 ? (
              <div className="flex min-h-72 flex-col items-center justify-center px-5 text-center">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-2xl text-slate-400">
                  ⇄
                </div>

                <h3 className="font-semibold text-slate-800">
                  No transfers found
                </h3>

                <p className="mt-2 max-w-xs text-xs leading-5 text-slate-500">
                  {transfers.length === 0
                    ? "Your transfer history will appear here after your first internal transfer."
                    : "Try another search or date range."}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] text-left">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-5 py-4">Date</th>
                      <th className="px-5 py-4">Route</th>
                      <th className="px-5 py-4">Narration</th>
                      <th className="px-5 py-4">Reference</th>
                      <th className="px-5 py-4 text-right">Amount</th>
                      <th className="px-5 py-4 text-center">Actions</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {filteredTransfers.map((item) => (
                      <tr
                        key={item.id}
                        className="transition hover:bg-slate-50"
                      >
                        <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-500">
                          {formatDate(item.transferDate)}
                        </td>

                        <td className="px-5 py-4">
                          <div className="space-y-1">
                            <p className="text-sm font-semibold text-slate-900">
                              {item.fromAccount?.name}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              ↓ transfer to
                            </p>
                            <p className="text-sm font-semibold text-[#2653FF]">
                              {item.toAccount?.name}
                            </p>
                          </div>
                        </td>

                        <td className="max-w-52 px-5 py-4">
                          <p className="truncate text-sm text-slate-600">
                            {item.narration || "—"}
                          </p>
                        </td>

                        <td className="px-5 py-4 text-xs text-slate-500">
                          {item.reference || "No reference"}
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-right text-sm font-bold text-[#2653FF]">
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
                              onClick={() => setDeletingTransfer(item)}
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
                Showing up to 500 latest records. Transfer entries are treated
                as internal movement, not income or expense.
              </p>
            </div>
          </section>
        </div>

        {/* FOOTER */}
        <footer className="mt-7 flex flex-wrap justify-between gap-2 text-xs text-slate-400">
          <span>XO Cashbook · Transfer Management</span>
          <span>Professional Internal Fund Movement Module</span>
        </footer>
      </div>

      {/* EDIT MODAL */}
      {editingTransfer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-transfer-title"
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-blue-600">
                  Update Transfer
                </p>
                <h2
                  id="edit-transfer-title"
                  className="mt-1 text-xl font-bold text-slate-900"
                >
                  Edit Transfer
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setEditingTransfer(null)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-xl text-slate-500 hover:bg-slate-200"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4 p-6">
              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Transfer Date *
                </label>
                <input
                  type="date"
                  required
                  value={editForm.transferDate}
                  onChange={(e) =>
                    handleEditChange("transferDate", e.target.value)
                  }
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  From Account *
                </label>
                <select
                  required
                  value={editForm.fromAccountId}
                  onChange={(e) =>
                    handleEditChange("fromAccountId", e.target.value)
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500"
                >
                  {editAccountOptions.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name}
                      {account.isActive === false
                        ? " (Inactive - existing)"
                        : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  To Account *
                </label>
                <select
                  required
                  value={editForm.toAccountId}
                  onChange={(e) =>
                    handleEditChange("toAccountId", e.target.value)
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-500"
                >
                  {editAccountOptions.map((account) => (
                    <option
                      key={account.id}
                      value={account.id}
                      disabled={account.id === editForm.fromAccountId}
                    >
                      {account.name}
                      {account.isActive === false
                        ? " (Inactive - existing)"
                        : ""}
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
                  onChange={(e) =>
                    handleEditChange("amount", e.target.value)
                  }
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
                  onChange={(e) =>
                    handleEditChange("narration", e.target.value)
                  }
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
                  onChange={(e) =>
                    handleEditChange("reference", e.target.value)
                  }
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={updating}
                  onClick={() => setEditingTransfer(null)}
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

      {/* DELETE MODAL */}
      {deletingTransfer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-transfer-title"
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-xl text-red-600">
              !
            </div>

            <h2
              id="delete-transfer-title"
              className="text-lg font-bold text-slate-900"
            >
              Delete Transfer?
            </h2>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              Are you sure you want to permanently delete this transfer record?
              This action cannot be undone.
            </p>

            <div className="mt-4 rounded-2xl border border-slate-100 bg-slate-50 p-4">
              <div className="flex justify-between gap-3 text-sm">
                <span className="text-slate-500">Route</span>
                <span className="text-right font-semibold text-slate-800">
                  {deletingTransfer.fromAccount?.name} →{" "}
                  {deletingTransfer.toAccount?.name}
                </span>
              </div>

              <div className="mt-3 flex justify-between gap-3 text-sm">
                <span className="text-slate-500">Date</span>
                <span className="font-medium text-slate-800">
                  {formatDate(deletingTransfer.transferDate)}
                </span>
              </div>

              <div className="mt-3 flex justify-between gap-3 text-sm">
                <span className="text-slate-500">Amount</span>
                <span className="font-bold text-slate-900">
                  {money(deletingTransfer.amount)}
                </span>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeletingTransfer(null)}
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