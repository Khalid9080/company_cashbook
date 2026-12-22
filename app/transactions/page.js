
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  CircleAlert,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Wallet,
  X,
  ReceiptText,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import DatePicker from "@/components/ui/DatePicker";

const today = () => {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
};

const emptyForm = {
  transactionDate: today(),
  brandId: "",
  accountId: "",
  partyId: "",
  expenseHeadId: "",
  expenseParticularId: "",
  particularId: "",
  amount: "",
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

async function apiRequest(url, options = {}) {
  const response = await fetch(url, {
    cache: "no-store",
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });

  const result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || "Something went wrong.");
  }

  return result;
}

function Field({ label, required, children }) {
  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-semibold text-slate-700">
        {label} {required && <span className="text-rose-500">*</span>}
      </label>
      {children}
    </div>
  );
}

function getExpenseHeadId(item) {
  return item?.expenseHeadId || item?.expenseHead?.id || "";
}

function SelectField({ value, onChange, children, disabled = false }) {
  return (
    <select
      value={value}
      onChange={onChange}
      disabled={disabled}
      className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-50 disabled:bg-slate-100 disabled:text-slate-400"
    >
      {children}
    </select>
  );
}

export default function TransactionsPage() {
  const [type, setType] = useState("RECEIVED");

  const [accounts, setAccounts] = useState([]);
  const [brands, setBrands] = useState([]);
  const [parties, setParties] = useState([]);
  const [expenseHeads, setExpenseHeads] = useState([]);
  const [expenseParticulars, setExpenseParticulars] = useState([]);
  const [legacyParticulars, setLegacyParticulars] = useState([]);
  const [transactions, setTransactions] = useState([]);

  const [form, setForm] = useState(emptyForm);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [brandFilter, setBrandFilter] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [appliedFrom, setAppliedFrom] = useState("");
  const [appliedTo, setAppliedTo] = useState("");

  const [editingTransaction, setEditingTransaction] = useState(null);
  const [deletingTransaction, setDeletingTransaction] = useState(null);
  const [editForm, setEditForm] = useState(emptyForm);

  const isReceived = type === "RECEIVED";

  const selectedAccount = accounts.find(
    (item) => item.id === form.accountId
  );

  // FILTER PARTICULARS FOR NEW PAYMENT
  const filteredExpenseParticulars = useMemo(
    () =>
      expenseParticulars.filter(
        (item) =>
          item.isActive &&
          item.expenseHeadId === form.expenseHeadId
      ),
    [expenseParticulars, form.expenseHeadId]
  );

  // FILTER PARTICULARS FOR EDIT PAYMENT
  const editExpenseParticulars = useMemo(() => {
    const selectedHeadId = editForm.expenseHeadId;

    if (!selectedHeadId || editingTransaction?.type !== "PAYMENT") {
      return [];
    }

    return expenseParticulars.filter((item) => {
      const belongsToSelectedHead =
        getExpenseHeadId(item) === selectedHeadId;

      const isAvailable =
        item.isActive !== false ||
        item.id === editForm.expenseParticularId;

      return belongsToSelectedHead && isAvailable;
    });
  }, [
    expenseParticulars,
    editingTransaction,
    editForm.expenseHeadId,
    editForm.expenseParticularId,
  ]);

  // LOAD DATA
  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({ type });

      if (appliedFrom) params.set("from", appliedFrom);
      if (appliedTo) params.set("to", appliedTo);

      const [
        accountData,
        brandData,
        partyData,
        headData,
        expenseData,
        legacyData,
        transactionData,
      ] = await Promise.all([
        apiRequest("/api/accounts"),
        apiRequest("/api/brands"),
        apiRequest("/api/parties"),
        apiRequest("/api/expense-heads"),
        apiRequest("/api/expense-particulars"),
        apiRequest(`/api/particulars?type=${type}`),
        apiRequest(`/api/transactions?${params.toString()}`),
      ]);

      const activeAccounts = (accountData.data || []).filter(
        (item) => item.isActive
      );

      setAccounts(activeAccounts);
      setBrands((brandData.data || []).filter((item) => item.isActive));
      setParties((partyData.data || []).filter((item) => item.isActive));

      setExpenseHeads(
        (headData.data || []).filter((item) => item.isActive)
      );

      setExpenseParticulars(expenseData.data || []);
      setLegacyParticulars(legacyData.data || []);
      setTransactions(transactionData.data || []);

      setForm((prev) => ({
        ...prev,
        transactionDate: prev.transactionDate || today(),
        accountId: activeAccounts.some(
          (item) => item.id === prev.accountId
        )
          ? prev.accountId
          : activeAccounts[0]?.id || "",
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

  // CHANGE TRANSACTION TYPE
  function changeType(nextType) {
    setType(nextType);

    setForm({
      ...emptyForm,
      transactionDate: today(),
    });

    setSearch("");
    setError("");
    setSuccess("");
    setEditingTransaction(null);
    setDeletingTransaction(null);
  }

  // UPDATE FORM
  function updateForm(field, value) {
    setForm((prev) => {
      const next = { ...prev, [field]: value };

      if (field === "expenseHeadId") {
        next.expenseParticularId = "";
      }

      return next;
    });
  }

  // CREATE TRANSACTION
  async function handleSubmit(e) {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!form.transactionDate || !form.accountId || !form.amount) {
      setError("Please complete all required fields.");
      return;
    }

    if (
      !/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(form.amount) ||
      Number(form.amount) <= 0
    ) {
      setError("Enter a valid amount.");
      return;
    }

    if (isReceived && (!form.brandId || !form.partyId)) {
      setError("Please select Brand and Party Name.");
      return;
    }

    if (
      !isReceived &&
      (!form.expenseHeadId || !form.expenseParticularId)
    ) {
      setError("Please select an Expense Head and Expense Particular.");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        transactionDate: form.transactionDate,
        type,
        amount: form.amount,
        accountId: form.accountId,
        narration: form.narration.trim() || null,
        reference: form.reference.trim() || null,
      };

      if (isReceived) {
        payload.brandId = form.brandId;
        payload.partyId = form.partyId;
      } else {
        const selectedParticular = expenseParticulars.find(
          (item) => item.id === form.expenseParticularId
        );

        if (
          !selectedParticular ||
          getExpenseHeadId(selectedParticular) !== form.expenseHeadId
        ) {
          setError("Selected Expense Particular does not match Expense Head.");
          return;
        }

        payload.expenseParticularId = form.expenseParticularId;
      }

      await apiRequest("/api/transactions", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setSuccess(
        isReceived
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

  // DISPLAY TRANSACTION NAME
  function transactionName(item) {
    if (item.type === "RECEIVED") {
      return item.party?.name || item.particular?.name || "—";
    }

    return (
      item.expenseParticular?.name ||
      item.particular?.name ||
      "—"
    );
  }

  // DISPLAY TRANSACTION CATEGORY
  function transactionCategory(item) {
    if (item.type === "RECEIVED") {
      return item.brand?.name || "Legacy transaction";
    }

    return (
      item.expenseParticular?.expenseHead?.name ||
      "Legacy transaction"
    );
  }

  // BRAND BADGES
  function renderTransactionCategory(item) {
    const category = transactionCategory(item);

    if (item.type === "RECEIVED" && item.brand?.name) {
      const brandName = item.brand.name.trim().toLowerCase();

      const badgeClass =
        brandName === "xo"
          ? "border-rose-200 bg-rose-50 text-rose-700"
          : brandName === "kieslect"
            ? "border-blue-200 bg-blue-50 text-blue-900"
            : "border-slate-200 bg-slate-50 text-slate-600";

      return (
        <span
          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${badgeClass}`}
        >
          {item.brand.name}
        </span>
      );
    }

    return (
      <span className="text-[10px] text-slate-400">
        {category}
      </span>
    );
  }

  // OPEN EDIT
  function openEdit(item) {
    setError("");
    setSuccess("");

    const isLegacy =
      !item.brandId &&
      !item.partyId &&
      !item.expenseParticularId;

    setEditingTransaction({
      ...item,
      isLegacy,
    });

    const headId = getExpenseHeadId(item.expenseParticular);

    setEditForm({
      transactionDate: item.transactionDate.slice(0, 10),
      amount: String(item.amount),
      accountId: item.accountId,
      brandId: item.brandId || "",
      partyId: item.partyId || "",
      expenseHeadId: headId,
      expenseParticularId: item.expenseParticularId || "",
      particularId: item.particularId || "",
      narration: item.narration || "",
      reference: item.reference || "",
    });
  }

  // UPDATE TRANSACTION
  async function handleEditSubmit(e) {
    e.preventDefault();

    if (!editingTransaction) return;

    setError("");
    setSuccess("");

    if (!editForm.accountId || !editForm.amount) {
      setError("Account and Amount are required.");
      return;
    }

    if (
      !/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(editForm.amount) ||
      Number(editForm.amount) <= 0
    ) {
      setError("Enter a valid amount.");
      return;
    }

    const item = editingTransaction;

    const payload = {
      transactionDate: editForm.transactionDate,
      amount: editForm.amount,
      accountId: editForm.accountId,
      narration: editForm.narration.trim() || null,
      reference: editForm.reference.trim() || null,
    };

    if (item.isLegacy) {
      if (!editForm.particularId) {
        setError("Select the original Particular.");
        return;
      }

      payload.particularId = editForm.particularId;
    } else if (item.type === "RECEIVED") {
      if (!editForm.brandId || !editForm.partyId) {
        setError("Brand and Party Name are required.");
        return;
      }

      payload.brandId = editForm.brandId;
      payload.partyId = editForm.partyId;
    } else {
      if (!editForm.expenseHeadId || !editForm.expenseParticularId) {
        setError("Expense Head and Expense Particular are required.");
        return;
      }

      const selectedExpenseParticular = expenseParticulars.find(
        (particular) => particular.id === editForm.expenseParticularId
      );

      if (
        !selectedExpenseParticular ||
        getExpenseHeadId(selectedExpenseParticular) !== editForm.expenseHeadId
      ) {
        setError(
          "Selected Expense Particular does not belong to the selected Expense Head."
        );
        return;
      }

      payload.expenseParticularId = editForm.expenseParticularId;
    }

    setUpdating(true);

    try {
      await apiRequest(`/api/transactions/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });

      setEditingTransaction(null);
      setSuccess("Transaction updated successfully.");

      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdating(false);
    }
  }

  // DELETE TRANSACTION
  async function handleDelete() {
    if (!deletingTransaction) return;

    setDeleting(true);
    setError("");
    setSuccess("");

    try {
      await apiRequest(
        `/api/transactions/${deletingTransaction.id}`,
        { method: "DELETE" }
      );

      setDeletingTransaction(null);
      setSuccess("Transaction deleted successfully.");

      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleting(false);
    }
  }

  // DATE FILTER
  function applyDateFilter() {
    if (dateFrom && dateTo && dateFrom > dateTo) {
      setError("Start date cannot be after end date.");
      return;
    }

    setError("");
    setAppliedFrom(dateFrom);
    setAppliedTo(dateTo);
  }

  function clearDateFilter() {
    setDateFrom("");
    setDateTo("");
    setAppliedFrom("");
    setAppliedTo("");
  }

  // SEARCH
// SEARCH + BRAND FILTER
const filteredTransactions = useMemo(() => {
  let result = transactions;

  // Brand filter applies ONLY to Received
  if (isReceived && brandFilter !== "ALL") {
    result = result.filter(
      (item) => item.brand?.id === brandFilter
    );
  }

  // Search filter
  const query = search.toLowerCase().trim();

  if (query) {
    result = result.filter((item) => {
      const values = [
        item.account?.name,
        item.brand?.name,
        item.party?.name,
        item.particular?.name,
        item.expenseParticular?.name,
        item.expenseParticular?.expenseHead?.name,
        item.narration,
        item.reference,
      ];

      return values
        .filter(Boolean)
        .some((value) =>
          String(value).toLowerCase().includes(query)
        );
    });
  }

  return result;
}, [transactions, search, brandFilter, isReceived]);

  const totalAmount = transactions.reduce(
    (sum, item) => sum + Number(item.amount),
    0
  );

  const accent = isReceived
    ? "text-emerald-700"
    : "text-rose-700";

  return (
    <main className="min-h-full space-y-6 text-slate-900">

      {/* HEADER */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-indigo-600">
              <Wallet size={15} />
              Financial Operations
            </div>

            <h1 className="text-3xl font-bold tracking-tight">
              Transactions
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Manage received money and business expenses.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Active Accounts</p>
              <p className="mt-1 text-2xl font-bold">
                {accounts.length}
              </p>
            </div>

            <div className="rounded-2xl border bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Loaded Entries</p>
              <p className="mt-1 text-2xl font-bold">
                {transactions.length}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ALERTS */}
      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <span className="flex items-center gap-2">
            <CircleAlert size={18} />
            {error}
          </span>

          <button onClick={() => setError("")} aria-label="Close">
            <X size={17} />
          </button>
        </div>
      )}

      {success && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <CheckCircle2 size={18} />
          {success}
        </div>
      )}

      {/* TYPE SELECTOR */}
      <section className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => changeType("RECEIVED")}
          className={`flex items-center justify-center gap-3 rounded-2xl border p-4 font-bold transition ${
            isReceived
              ? "border-emerald-600 bg-emerald-600 text-white shadow-md"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          <ArrowDownLeft size={21} />
          <span>Received</span>
        </button>

        <button
          type="button"
          onClick={() => changeType("PAYMENT")}
          className={`flex items-center justify-center gap-3 rounded-2xl border p-4 font-bold transition ${
            !isReceived
              ? "border-rose-600 bg-rose-600 text-white shadow-md"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          <ArrowUpRight size={21} />
          <span>Payment</span>
        </button>
      </section>

      {/* SUMMARY */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Total Entries</p>
          <p className="mt-2 text-2xl font-bold">{transactions.length}</p>
        </div>

        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            {isReceived ? "Total Received" : "Total Payments"}
          </p>

          <p className={`mt-2 text-2xl font-bold ${accent}`}>
            {money(totalAmount)}
          </p>
        </div>

        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">
            {isReceived ? "Available Brands" : "Expense Heads"}
          </p>

          <p className="mt-2 text-2xl font-bold">
            {isReceived ? brands.length : expenseHeads.length}
          </p>
        </div>
      </section>

      {/* FORM + HISTORY */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">

        {/* ENTRY FORM */}
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm xl:col-span-4">

          <div className={`border-b p-5 ${
            isReceived ? "bg-emerald-50" : "bg-rose-50"
          }`}>
            <div className="flex items-center gap-3">
              {isReceived
                ? <ArrowDownLeft className="text-emerald-700" size={24} />
                : <ArrowUpRight className="text-rose-700" size={24} />
              }

              <div>
                <h2 className="font-bold text-slate-900">
                  {isReceived ? "Record Money Received" : "Record Payment"}
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  Enter the transaction details.
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 p-5">

            {/* TRANSACTION DATE */}
            <Field label="Transaction Date" required>
              <DatePicker
                value={form.transactionDate}
                onChange={(date) => updateForm("transactionDate", date)}
                min={selectedAccount?.openingDate?.slice(0, 10)}
                required
                className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-3 text-sm"
              />
            </Field>

            {/* BRAND */}
            {isReceived && (
              <Field label="Brand" required>
                <SelectField
                  value={form.brandId}
                  onChange={(e) => updateForm("brandId", e.target.value)}
                >
                  <option value="">Select Brand</option>

                  {brands.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </SelectField>
              </Field>
            )}

            {/* EXPENSE HEAD AND PARTICULAR */}
            {!isReceived && (
              <>
                <Field label="Expense Head" required>
                  <SelectField
                    value={form.expenseHeadId}
                    onChange={(e) =>
                      updateForm("expenseHeadId", e.target.value)
                    }
                  >
                    <option value="">Select Expense Head</option>

                    {expenseHeads.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </SelectField>
                </Field>

                <Field label="Expense Particular" required>
                  <SelectField
                    value={form.expenseParticularId}
                    disabled={!form.expenseHeadId}
                    onChange={(e) =>
                      updateForm("expenseParticularId", e.target.value)
                    }
                  >
                    <option value="">Select Expense Particular</option>

                    {filteredExpenseParticulars.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </SelectField>
                </Field>
              </>
            )}

            {/* ACCOUNT */}
            <Field
              label={isReceived ? "Account" : "Paid From Account"}
              required
            >
              <SelectField
                value={form.accountId}
                onChange={(e) => updateForm("accountId", e.target.value)}
              >
                <option value="">Select Account</option>

                {accounts.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.accountType})
                  </option>
                ))}
              </SelectField>
            </Field>

            {selectedAccount && !selectedAccount.openingBalanceVerified && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
                <strong>Opening balance unverified.</strong> Verify this
                account's starting balance before relying on final reports.
              </div>
            )}

            {/* PARTY NAME */}
            {isReceived && (
              <Field label="Party Name" required>
                <SelectField
                  value={form.partyId}
                  onChange={(e) => updateForm("partyId", e.target.value)}
                >
                  <option value="">Select Party Name</option>

                  {parties.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </SelectField>
              </Field>
            )}

            {/* AMOUNT */}
            <Field label="Amount (BDT)" required>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-slate-400">
                  {"\u09F3"}
                </span>

                <Input
                  type="number"
                  required
                  min="0.01"
                  max="999999999999.99"
                  step="0.01"
                  value={form.amount}
                  onChange={(e) => updateForm("amount", e.target.value)}
                  placeholder="0.00"
                  className="h-12 rounded-xl pl-9 text-lg font-bold"
                />
              </div>
            </Field>

            {/* NARRATION */}
            <Field label="Narration">
              <textarea
                rows={3}
                maxLength={500}
                value={form.narration}
                onChange={(e) => updateForm("narration", e.target.value)}
                placeholder="Write transaction details..."
                className="w-full resize-y rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-50"
              />
            </Field>

            {/* REFERENCE */}
            <Field label="Reference (Optional)">
              <Input
                maxLength={100}
                value={form.reference}
                onChange={(e) => updateForm("reference", e.target.value)}
                placeholder="Invoice / voucher / reference"
                className="h-11 rounded-xl"
              />
            </Field>

            <Button
              type="submit"
              disabled={
                saving ||
                loading ||
                !accounts.length ||
                (isReceived
                  ? !brands.length || !parties.length
                  : !expenseHeads.length || !expenseParticulars.length)
              }
              className={`h-12 w-full rounded-xl font-bold text-white ${
                isReceived
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-rose-600 hover:bg-rose-700"
              }`}
            >
              {saving ? (
                <>
                  <RefreshCw size={16} className="mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Plus size={17} className="mr-2" />
                  {isReceived ? "Record Received" : "Record Payment"}
                </>
              )}
            </Button>

            {!loading && !accounts.length && (
              <p className="text-xs text-rose-600">
                No active accounts available.
              </p>
            )}
          </form>
        </section>

        {/* TRANSACTION HISTORY */}
        <section className="min-w-0 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm xl:col-span-8">

          <div className="flex flex-col gap-4 border-b p-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="font-bold text-slate-900">Transaction History</h2>

              <p className="mt-1 text-xs text-slate-500">
                Recent {type.toLowerCase()} records
              </p>
            </div>

            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <Search
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />

                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search..."
                  className="h-10 rounded-xl pl-9"
                />
              </div>

              <Button
                type="button"
                variant="outline"
                onClick={loadData}
                disabled={loading}
                className="h-10 rounded-xl"
              >
                <RefreshCw
                  size={15}
                  className={loading ? "animate-spin" : ""}
                />
              </Button>
            </div>
          </div>

{/* BRAND FILTER - RECEIVED ONLY */}
{isReceived && (
  <div className="flex flex-col gap-3 border-b bg-white p-4 sm:flex-row sm:items-end">
    <div className="w-full sm:max-w-xs">
      <Field label="Filter by Brand">
        <select
          value={brandFilter}
          onChange={(e) => setBrandFilter(e.target.value)}
          className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        >
          <option value="ALL">Both Brands (All)</option>

          {brands
            ?.filter((brand) => brand.isActive)
            .map((brand) => (
              <option key={brand.id} value={brand.id}>
                {brand.name}
              </option>
            ))}
        </select>
      </Field>
    </div>

    <button
      type="button"
      onClick={() => setBrandFilter("ALL")}
      className="h-10 rounded-lg border border-gray-300 bg-gray-50 px-4 text-sm font-medium text-gray-700 transition hover:bg-gray-100"
    >
      Reset Filter
    </button>
  </div>
)}

          {/* DATE FILTER */}
          <div className="grid grid-cols-1 gap-3 border-b bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto_auto] lg:items-end">

            <Field label="From Date">
              <DatePicker
                value={dateFrom}
                onChange={setDateFrom}
                className="h-10 rounded-xl border border-slate-200 bg-white pl-3 text-sm"
              />
            </Field>

            <Field label="To Date">
              <DatePicker
                value={dateTo}
                onChange={setDateTo}
                className="h-10 rounded-xl border border-slate-200 bg-white pl-3 text-sm"
              />
            </Field>

            <Button
              type="button"
              onClick={applyDateFilter}
              className="h-10 rounded-xl bg-slate-900"
            >
              Apply
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={clearDateFilter}
              className="h-10 rounded-xl"
            >
              Clear
            </Button>
          </div>

          {/* TABLE */}
          {loading ? (
            <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-slate-500">
              <RefreshCw size={20} className="animate-spin" />
              Loading transactions...
            </div>
          ) : filteredTransactions.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center p-8 text-center">
              <ReceiptText size={32} className="mb-3 text-slate-300" />

              <h3 className="font-bold text-slate-800">
                No transactions found
              </h3>

              <p className="mt-2 text-xs text-slate-500">
                Your transaction records will appear here.
              </p>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[850px] text-left">

                  <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-4">Date</th>

                      <th className="px-4 py-4">
                        {isReceived ? "Party / Brand" : "Expense"}
                      </th>

                      <th className="px-4 py-4">Account</th>
                      <th className="px-4 py-4">Narration</th>
                      <th className="px-4 py-4 text-right">Amount</th>
                      <th className="px-4 py-4 text-center">Actions</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {filteredTransactions.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50">

                        <td className="whitespace-nowrap px-4 py-4 text-xs text-slate-500">
                          {formatDate(item.transactionDate)}
                        </td>

                        <td className="px-4 py-4">
                          <p className="text-sm font-semibold text-slate-800">
                            {transactionName(item)}
                          </p>

                          <p className="mt-1">
                            {renderTransactionCategory(item)}
                          </p>

                          <p className="mt-1 text-[10px] text-slate-400">
                            {item.reference || "No reference"}
                          </p>
                        </td>

                        <td className="px-4 py-4 text-xs font-medium text-slate-700">
                          {item.account?.name || "—"}
                        </td>

                        <td className="max-w-40 px-4 py-4 text-xs text-slate-500">
                          <p className="truncate">
                            {item.narration || "—"}
                          </p>
                        </td>

                        <td className={`whitespace-nowrap px-4 py-4 text-right text-sm font-bold ${
                          isReceived ? "text-emerald-700" : "text-rose-700"
                        }`}>
                          {isReceived ? "+" : "−"}{money(item.amount)}
                        </td>

                        <td className="px-4 py-4">
                          <div className="flex justify-center gap-2">

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => openEdit(item)}
                              className="h-8 rounded-lg"
                            >
                              <Pencil size={13} className="mr-1" />
                              Edit
                            </Button>

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setDeletingTransaction(item)}
                              className="h-8 rounded-lg border-rose-200 text-rose-700 hover:bg-rose-50"
                            >
                              <Trash2 size={13} className="mr-1" />
                              Delete
                            </Button>

                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* MOBILE VIEW */}
              <div className="grid gap-3 p-4 md:hidden">
                {filteredTransactions.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-2xl border border-slate-200 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold">
                          {transactionName(item)}
                        </p>

                        <p className="mt-1 text-xs text-slate-500">
                          {formatDate(item.transactionDate)}
                        </p>

                        <p className="mt-1">
                          {renderTransactionCategory(item)}
                        </p>
                      </div>

                      <p className={`text-sm font-bold ${
                        isReceived ? "text-emerald-700" : "text-rose-700"
                      }`}>
                        {isReceived ? "+" : "−"}{money(item.amount)}
                      </p>
                    </div>

                    <div className="mt-3 border-t pt-3 text-xs text-slate-500">
                      <p>Account: {item.account?.name || "—"}</p>

                      <p className="mt-1">
                        Reference: {item.reference || "—"}
                      </p>

                      {item.narration && (
                        <p className="mt-2">{item.narration}</p>
                      )}
                    </div>

                    <div className="mt-3 flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => openEdit(item)}
                        className="flex-1 rounded-xl"
                      >
                        <Pencil size={14} className="mr-2" />
                        Edit
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setDeletingTransaction(item)}
                        className="flex-1 rounded-xl border-rose-200 text-rose-700"
                      >
                        <Trash2 size={14} className="mr-2" />
                        Delete
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}

          <div className="border-t bg-slate-50 px-5 py-3 text-xs text-slate-400">
            Showing {filteredTransactions.length} of {transactions.length} loaded records. Maximum 500 recent records.
          </div>
        </section>
      </div>

      {/* EDIT DIALOG */}
      {editingTransaction && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !updating) {
              setEditingTransaction(null);
            }
          }}
        >
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white shadow-2xl">

            <div className="flex items-center justify-between border-b p-5">
              <div>
                <h2 className="text-lg font-bold">Edit Transaction</h2>

                <p className="mt-1 text-xs text-slate-500">
                  Update the transaction information.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setEditingTransaction(null)}
                disabled={updating}
                className="rounded-lg p-2 hover:bg-slate-100"
              >
                <X size={19} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4 p-5">

              <Field label="Transaction Date" required>
                <DatePicker
                  value={editForm.transactionDate}
                  onChange={(date) =>
                    setEditForm((prev) => ({
                      ...prev,
                      transactionDate: date,
                    }))
                  }
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-3 text-sm"
                  required
                />
              </Field>

              <Field label="Account" required>
                <SelectField
                  value={editForm.accountId}
                  onChange={(e) =>
                    setEditForm({ ...editForm, accountId: e.target.value })
                  }
                >
                  {editForm.accountId &&
                    !accounts.some((a) => a.id === editForm.accountId) && (
                      <option value={editForm.accountId}>
                        {editingTransaction.account?.name || "Existing account (inactive)"}
                      </option>
                    )}

                  {accounts.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </SelectField>
              </Field>

              {editingTransaction.isLegacy ? (
                <Field label="Original Particular" required>
                  <SelectField
                    value={editForm.particularId}
                    onChange={(e) =>
                      setEditForm({ ...editForm, particularId: e.target.value })
                    }
                  >
                    {editForm.particularId &&
                      !legacyParticulars.some(
                        (p) => p.id === editForm.particularId
                      ) && (
                        <option value={editForm.particularId}>
                          {editingTransaction.particular?.name || "Existing particular"}
                        </option>
                      )}

                    {legacyParticulars.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </SelectField>
                </Field>
              ) : editingTransaction.type === "RECEIVED" ? (
                <>
                  <Field label="Brand" required>
                    <SelectField
                      value={editForm.brandId}
                      onChange={(e) =>
                        setEditForm({ ...editForm, brandId: e.target.value })
                      }
                    >
                      {editForm.brandId &&
                        !brands.some((b) => b.id === editForm.brandId) && (
                          <option value={editForm.brandId}>
                            {editingTransaction.brand?.name || "Existing brand"}
                          </option>
                        )}

                      {brands.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </SelectField>
                  </Field>

                  <Field label="Party Name" required>
                    <SelectField
                      value={editForm.partyId}
                      onChange={(e) =>
                        setEditForm({ ...editForm, partyId: e.target.value })
                      }
                    >
                      {editForm.partyId &&
                        !parties.some((p) => p.id === editForm.partyId) && (
                          <option value={editForm.partyId}>
                            {editingTransaction.party?.name || "Existing party"}
                          </option>
                        )}

                      {parties.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </SelectField>
                  </Field>
                </>
              ) : (
                <>
                  <Field label="Expense Head" required>
                    <SelectField
                      value={editForm.expenseHeadId}
                      onChange={(e) => {
                        const head = e.target.value;

                        setEditForm((prev) => ({
                          ...prev,
                          expenseHeadId: head,
                          expenseParticularId: "",
                        }));
                      }}
                    >
                      <option value="">Select Expense Head</option>

                      {expenseHeads.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </SelectField>
                  </Field>

                  <Field label="Expense Particular" required>
                    <SelectField
                      value={editForm.expenseParticularId}
                      disabled={!editForm.expenseHeadId}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          expenseParticularId: e.target.value,
                        })
                      }
                    >
                      <option value="">Select Expense Particular</option>

                      {editExpenseParticulars.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </SelectField>
                  </Field>
                </>
              )}

              <Field label="Amount (BDT)" required>
                <Input
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={editForm.amount}
                  onChange={(e) =>
                    setEditForm({ ...editForm, amount: e.target.value })
                  }
                  className="h-11 rounded-xl"
                />
              </Field>

              <Field label="Narration">
                <textarea
                  rows={3}
                  maxLength={500}
                  value={editForm.narration}
                  onChange={(e) =>
                    setEditForm({ ...editForm, narration: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-indigo-400"
                />
              </Field>

              <Field label="Reference">
                <Input
                  maxLength={100}
                  value={editForm.reference}
                  onChange={(e) =>
                    setEditForm({ ...editForm, reference: e.target.value })
                  }
                  className="h-11 rounded-xl"
                />
              </Field>

              <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingTransaction(null)}
                  disabled={updating}
                  className="rounded-xl"
                >
                  Cancel
                </Button>

                <Button
                  type="submit"
                  disabled={updating}
                  className="rounded-xl bg-indigo-600 text-white hover:bg-indigo-700"
                >
                  {updating ? "Updating..." : "Save Changes"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE DIALOG */}
      {deletingTransaction && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">

            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
              <Trash2 size={22} />
            </div>

            <h2 className="text-lg font-bold">Delete Transaction?</h2>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              Are you sure you want to permanently delete this transaction?
              This action cannot be undone.
            </p>

            <div className="mt-4 space-y-3 rounded-xl bg-slate-50 p-4 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-slate-500">Particular</span>

                <span className="text-right font-semibold">
                  {transactionName(deletingTransaction)}
                </span>
              </div>

              <div className="flex justify-between gap-3">
                <span className="text-slate-500">Date</span>

                <span>
                  {formatDate(deletingTransaction.transactionDate)}
                </span>
              </div>

              <div className="flex justify-between gap-3">
                <span className="text-slate-500">Amount</span>

                <span className="font-bold">
                  {money(deletingTransaction.amount)}
                </span>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeletingTransaction(null)}
                disabled={deleting}
                className="rounded-xl"
              >
                Cancel
              </Button>

              <Button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="rounded-xl bg-rose-600 text-white hover:bg-rose-700"
              >
                {deleting ? "Deleting..." : "Yes, Delete"}
              </Button>
            </div>
          </div>
        </div>
      )}

    </main>
  );
}
