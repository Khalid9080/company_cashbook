"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowDownToLine,
  ArrowUpFromLine,
  ArrowUpRight,
  CheckCircle2,
  CircleAlert,
  ListFilter,
  Pencil,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Trash2,
  Wallet,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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
  return "\u09F3" + Number(value || 0).toLocaleString("en-BD", {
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

  const isReceived = type === "RECEIVED";
  const accentText = isReceived ? "text-emerald-700" : "text-rose-700";
  const accentBg = isReceived ? "bg-emerald-50" : "bg-rose-50";
  const accentBorder = isReceived ? "border-emerald-100" : "border-rose-100";

  return (
    <main className="min-h-full bg-transparent px-0 py-0 text-slate-900">
      <div className="mx-auto max-w-[1600px] space-y-6">

        {/* PAGE HEADER */}
        <section className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-7">
          <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-indigo-50 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-28 right-1/3 h-48 w-48 rounded-full bg-sky-50 blur-3xl" />

          <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-indigo-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-indigo-700">
                <Wallet size={13} />
                Financial operations
              </div>

              <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
                Transactions
              </h1>

              <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">
                Record money received and payments, then review and manage your cash flow.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:flex sm:min-w-[320px]">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                  Active accounts
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
                  {accounts.length}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                  Entries loaded
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
                  {transactions.length}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ALERTS */}
        {error && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-800"
          >
            <div className="flex items-start gap-2.5">
              <CircleAlert size={18} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError("")}
              className="rounded-lg p-1 text-rose-500 transition hover:bg-rose-100"
              aria-label="Dismiss error"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {success && (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm font-medium text-emerald-800"
          >
            <CheckCircle2 size={18} className="shrink-0" />
            {success}
          </div>
        )}

        {/* TRANSACTION TYPE SELECTOR */}
        <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Choose transaction type</h2>
            <p className="mt-1 text-xs text-slate-500">
              Select whether money is coming in or going out.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm sm:min-w-[360px]">
            <button
              type="button"
              onClick={() => changeType("RECEIVED")}
              aria-pressed={isReceived}
              className={`flex min-h-14 items-center justify-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-all ${
                isReceived
                  ? "bg-emerald-600 text-white shadow-md shadow-emerald-900/10"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                isReceived ? "bg-white/15" : "bg-emerald-50 text-emerald-700"
              }`}>
                <ArrowDownLeft size={19} />
              </span>
              <span>
                <span className="block text-sm font-bold">Received</span>
                <span className={`block text-[10px] ${
                  isReceived ? "text-emerald-50" : "text-slate-400"
                }`}>Money in</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => changeType("PAYMENT")}
              aria-pressed={!isReceived}
              className={`flex min-h-14 items-center justify-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-all ${
                !isReceived
                  ? "bg-rose-600 text-white shadow-md shadow-rose-900/10"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                !isReceived ? "bg-white/15" : "bg-rose-50 text-rose-700"
              }`}>
                <ArrowUpRight size={19} />
              </span>
              <span>
                <span className="block text-sm font-bold">Payment</span>
                <span className={`block text-[10px] ${
                  !isReceived ? "text-rose-50" : "text-slate-400"
                }`}>Money out</span>
              </span>
            </button>
          </div>
        </section>

        {/* SUMMARY CARDS */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-500">Loaded entries</p>
                <p className="mt-2 text-2xl font-bold tabular-nums text-slate-950">
                  {transactions.length}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">Latest records returned by the API</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                <ReceiptText size={19} />
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-500">
                  {isReceived ? "Total received" : "Total payments"}
                </p>
                <p className={`mt-2 truncate text-2xl font-bold tabular-nums ${
                  isReceived ? "text-emerald-700" : "text-rose-700"
                }`}>
                  {money(selectedTotal)}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">Sum of currently loaded records</p>
              </div>
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                isReceived ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
              }`}>
                {isReceived ? <ArrowDownToLine size={19} /> : <ArrowUpFromLine size={19} />}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-500">Available particulars</p>
                <p className="mt-2 text-2xl font-bold tabular-nums text-slate-950">
                  {particulars.length}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Active {type.toLowerCase()} categories
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <ListFilter size={19} />
              </div>
            </div>
          </div>
        </section>

        {/* MAIN CONTENT */}
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">

          {/* ENTRY FORM */}
          <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm xl:col-span-4">
            <div className={`border-b px-5 py-5 sm:px-6 ${accentBg} ${accentBorder}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className={`text-[10px] font-bold uppercase tracking-[0.16em] ${accentText}`}>
                    New entry
                  </p>
                  <h2 className="mt-1.5 text-lg font-bold tracking-tight text-slate-950">
                    {isReceived ? "Record money received" : "Record a payment"}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Enter the transaction details below.
                  </p>
                </div>
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white shadow-sm ${accentText}`}>
                  {isReceived ? <ArrowDownLeft size={22} /> : <ArrowUpRight size={22} />}
                </div>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-5 sm:p-6">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Transaction date <span className="text-rose-500">*</span>
                </label>
                <Input
                  type="date"
                  required
                  value={form.transactionDate}
                  onChange={(e) => setForm({ ...form, transactionDate: e.target.value })}
                  min={selectedAccount?.openingDate?.slice(0, 10)}
                  className="h-11 rounded-xl border-slate-200 bg-slate-50/70 text-sm shadow-none focus-visible:ring-2 focus-visible:ring-indigo-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Account <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={form.accountId}
                  onChange={(e) => setForm({ ...form, accountId: e.target.value })}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-sm text-slate-800 outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-50"
                >
                  <option value="">Choose an account</option>
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name} ({account.accountType})
                    </option>
                  ))}
                </select>
              </div>

              {selectedAccount && !selectedAccount.openingBalanceVerified && (
                <div className="flex gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-5 text-amber-900">
                  <CircleAlert size={16} className="mt-0.5 shrink-0 text-amber-700" />
                  <span>
                    <strong>Opening balance unverified.</strong> Verify the starting balance before relying on final balance reports.
                  </span>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Particular <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={form.particularId}
                  onChange={(e) => setForm({ ...form, particularId: e.target.value })}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-sm text-slate-800 outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-50"
                >
                  <option value="">Choose a particular</option>
                  {particulars.map((item) => (
                    <option key={item.id} value={item.id}>{item.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Amount (BDT) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-base font-bold text-slate-400">
                    {"\u09F3"}
                  </span>
                  <Input
                    type="number"
                    required
                    min="0.01"
                    max="999999999999.99"
                    step="0.01"
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    placeholder="0.00"
                    className={`h-14 rounded-xl border-slate-200 bg-slate-50/70 pl-9 text-xl font-bold tabular-nums shadow-none focus-visible:bg-white focus-visible:ring-4 ${
                      isReceived
                        ? "focus-visible:border-emerald-500 focus-visible:ring-emerald-50"
                        : "focus-visible:border-rose-500 focus-visible:ring-rose-50"
                    }`}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Narration
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={form.narration}
                  onChange={(e) => setForm({ ...form, narration: e.target.value })}
                  placeholder="Write transaction details..."
                  className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-50"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Reference <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <Input
                  maxLength={100}
                  value={form.reference}
                  onChange={(e) => setForm({ ...form, reference: e.target.value })}
                  placeholder="Invoice / voucher / reference"
                  className="h-11 rounded-xl border-slate-200 bg-slate-50/70 text-sm shadow-none focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-indigo-100"
                />
              </div>

              <Button
                type="submit"
                disabled={saving || loading || !accounts.length || !particulars.length}
                className={`h-12 w-full rounded-xl text-sm font-bold text-white shadow-sm transition disabled:cursor-not-allowed disabled:opacity-50 ${
                  isReceived
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-rose-600 hover:bg-rose-700"
                }`}
              >
                {saving ? (
                  <>
                    <RefreshCw size={16} className="mr-2 animate-spin" />
                    Saving transaction...
                  </>
                ) : (
                  <>
                    <Plus size={17} className="mr-2" />
                    {isReceived ? "Record received" : "Record payment"}
                  </>
                )}
              </Button>

              {!accounts.length && !loading && (
                <p className="text-center text-xs text-rose-600">No active accounts available.</p>
              )}

              {!particulars.length && !loading && (
                <p className="text-center text-xs text-rose-600">
                  No active particulars available for this type.
                </p>
              )}
            </form>
          </section>

          {/* TRANSACTION HISTORY */}
          <section className="min-w-0 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm xl:col-span-8">
            <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                    <ReceiptText size={18} />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-950">Transaction history</h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Recent {type.toLowerCase()} records
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative min-w-0 flex-1 sm:min-w-[220px]">
                  <Search
                    size={16}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <Input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search transactions..."
                    className="h-10 rounded-xl border-slate-200 bg-slate-50 pl-9 text-sm shadow-none focus-visible:bg-white"
                  />
                </div>

                <Button
                  type="button"
                  variant="outline"
                  onClick={loadData}
                  disabled={loading}
                  className="h-10 rounded-xl border-slate-200 px-3 text-xs font-semibold text-slate-700"
                >
                  <RefreshCw size={15} className={`mr-2 ${loading ? "animate-spin" : ""}`} />
                  Refresh
                </Button>
              </div>
            </div>

            {/* DATE FILTERS */}
            <div className="grid grid-cols-1 gap-3 border-b border-slate-100 bg-slate-50/70 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto] lg:items-end lg:p-5">
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold text-slate-500">From date</label>
                <Input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="h-10 rounded-xl border-slate-200 bg-white text-sm shadow-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-semibold text-slate-500">To date</label>
                <Input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="h-10 rounded-xl border-slate-200 bg-white text-sm shadow-none"
                />
              </div>

              <Button
                type="button"
                onClick={applyDateFilter}
                className="h-10 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Apply filter
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={clearDateFilter}
                className="h-10 rounded-xl border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600"
              >
                Clear
              </Button>
            </div>

            {/* HISTORY CONTENT */}
            {loading ? (
              <div className="flex min-h-72 flex-col items-center justify-center gap-3">
                <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-slate-200 border-t-indigo-600" />
                <p className="text-xs font-medium text-slate-400">Loading transactions...</p>
              </div>
            ) : filteredTransactions.length === 0 ? (
              <div className="flex min-h-72 flex-col items-center justify-center px-6 py-12 text-center">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                  <ReceiptText size={25} />
                </div>
                <h3 className="text-sm font-bold text-slate-800">No transactions found</h3>
                <p className="mt-1.5 max-w-xs text-xs leading-5 text-slate-500">
                  {transactions.length === 0
                    ? "Your transaction history will appear here after your first entry."
                    : "Try a different search term or date range."}
                </p>
              </div>
            ) : (
              <>
                {/* DESKTOP TABLE */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[760px] text-left">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/80 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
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
                        <tr key={item.id} className="transition-colors hover:bg-slate-50/80">
                          <td className="whitespace-nowrap px-5 py-4 text-xs font-medium text-slate-500">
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
                            <p className="text-xs font-semibold text-slate-700">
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
                            isReceived ? "text-emerald-700" : "text-rose-700"
                          }`}>
                            {isReceived ? "+" : "−"}{money(item.amount)}
                          </td>

                          <td className="px-5 py-4">
                            <div className="flex items-center justify-center gap-1.5">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => openEdit(item)}
                                className="h-8 rounded-lg border-slate-200 px-2.5 text-xs"
                              >
                                <Pencil size={13} className="mr-1.5" />
                                Edit
                              </Button>

                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setDeletingTransaction(item)}
                                className="h-8 rounded-lg border-rose-200 px-2.5 text-xs text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                              >
                                <Trash2 size={13} className="mr-1.5" />
                                Delete
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* MOBILE TRANSACTION CARDS */}
                <div className="grid gap-3 p-4 md:hidden">
                  {filteredTransactions.map((item) => (
                    <article
                      key={item.id}
                      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-900">
                            {item.particular?.name}
                          </p>
                          <p className="mt-1 text-[11px] text-slate-500">
                            {formatDate(item.transactionDate)}
                          </p>
                        </div>
                        <p className={`shrink-0 text-sm font-bold tabular-nums ${
                          isReceived ? "text-emerald-700" : "text-rose-700"
                        }`}>
                          {isReceived ? "+" : "−"}{money(item.amount)}
                        </p>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
                        <div className="min-w-0">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Account</p>
                          <p className="mt-1 truncate text-xs font-medium text-slate-700">
                            {item.account?.name || "—"}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Reference</p>
                          <p className="mt-1 truncate text-xs font-medium text-slate-700">
                            {item.reference || "—"}
                          </p>
                        </div>
                      </div>

                      {item.narration && (
                        <p className="mt-3 line-clamp-2 text-xs leading-5 text-slate-500">
                          {item.narration}
                        </p>
                      )}

                      <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openEdit(item)}
                          className="h-9 flex-1 rounded-xl border-slate-200 text-xs"
                        >
                          <Pencil size={14} className="mr-1.5" />
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setDeletingTransaction(item)}
                          className="h-9 flex-1 rounded-xl border-rose-200 text-xs text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                        >
                          <Trash2 size={14} className="mr-1.5" />
                          Delete
                        </Button>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            )}

            <div className="flex flex-col gap-1 border-t border-slate-100 bg-slate-50/60 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] text-slate-400">
                Showing {filteredTransactions.length} of {transactions.length} loaded records
              </p>
              <p className="text-[11px] text-slate-400">
                Maximum 500 recent records
              </p>
            </div>
          </section>
        </div>

      </div>

      {/* EDIT TRANSACTION DIALOG */}
      {editingTransaction && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-sm sm:p-6"
          onClick={() => !updating && setEditingTransaction(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-transaction-title"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white/95 px-5 py-4 backdrop-blur sm:px-6">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-indigo-600">Update record</p>
                <h2 id="edit-transaction-title" className="mt-1 text-lg font-bold text-slate-950">
                  Edit transaction
                </h2>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={updating}
                onClick={() => setEditingTransaction(null)}
                className="rounded-xl text-slate-500"
                aria-label="Close edit dialog"
              >
                <X size={18} />
              </Button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4 p-5 sm:p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">Transaction date *</label>
                  <Input
                    type="date"
                    required
                    value={editForm.transactionDate}
                    onChange={(e) => setEditForm({ ...editForm, transactionDate: e.target.value })}
                    className="h-11 rounded-xl border-slate-200"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">Amount (BDT) *</label>
                  <Input
                    type="number"
                    required
                    min="0.01"
                    max="999999999999.99"
                    step="0.01"
                    value={editForm.amount}
                    onChange={(e) => setEditForm({ ...editForm, amount: e.target.value })}
                    className="h-11 rounded-xl border-slate-200 text-base font-bold tabular-nums"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">Account *</label>
                  <select
                    required
                    value={editForm.accountId}
                    onChange={(e) => setEditForm({ ...editForm, accountId: e.target.value })}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-50"
                  >
                    {editAccountOptions.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name}{account.isActive === false ? " (Inactive - existing)" : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">Particular *</label>
                  <select
                    required
                    value={editForm.particularId}
                    onChange={(e) => setEditForm({ ...editForm, particularId: e.target.value })}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-50"
                  >
                    {editParticularOptions.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}{item.isActive === false ? " (Inactive - existing)" : ""}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">Narration</label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={editForm.narration}
                  onChange={(e) => setEditForm({ ...editForm, narration: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-50"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">Reference</label>
                <Input
                  maxLength={100}
                  value={editForm.reference}
                  onChange={(e) => setEditForm({ ...editForm, reference: e.target.value })}
                  className="h-11 rounded-xl border-slate-200"
                />
              </div>

              <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  disabled={updating}
                  onClick={() => setEditingTransaction(null)}
                  className="h-11 rounded-xl px-5"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={updating}
                  className="h-11 rounded-xl bg-indigo-600 px-5 text-white hover:bg-indigo-700"
                >
                  {updating ? (
                    <>
                      <RefreshCw size={15} className="mr-2 animate-spin" />
                      Updating...
                    </>
                  ) : (
                    "Save changes"
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION DIALOG */}
      {deletingTransaction && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
          onClick={() => !deleting && setDeletingTransaction(null)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-transaction-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
              <Trash2 size={21} />
            </div>

            <h2 id="delete-transaction-title" className="text-lg font-bold text-slate-950">
              Delete transaction?
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              Are you sure you want to permanently delete this transaction? This action cannot be undone.
            </p>

            <div className="mt-5 space-y-3 rounded-2xl border border-slate-100 bg-slate-50 p-4">
              <div className="flex items-start justify-between gap-3 text-sm">
                <span className="text-slate-500">Particular</span>
                <span className="text-right font-semibold text-slate-800">
                  {deletingTransaction.particular?.name}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="text-slate-500">Date</span>
                <span className="font-medium text-slate-800">
                  {formatDate(deletingTransaction.transactionDate)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="text-slate-500">Amount</span>
                <span className="font-bold tabular-nums text-slate-950">
                  {money(deletingTransaction.amount)}
                </span>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                disabled={deleting}
                onClick={() => setDeletingTransaction(null)}
                className="h-11 rounded-xl px-5"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="h-11 rounded-xl bg-rose-600 px-5 text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {deleting ? (
                  <>
                    <RefreshCw size={15} className="mr-2 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 size={15} className="mr-2" />
                    Yes, delete
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}