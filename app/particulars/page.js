"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  Tags,
  Users,
  FolderTree,
  ListTree,
  Plus,
  Search,
  RefreshCw,
  Pencil,
  Power,
  ChevronRight,
  Layers,
  Database,
  AlertCircle,
} from "lucide-react";

import { toast } from "sonner";

// Shadcn UI Components
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

// --------------------------------------------------
// CONFIGURATION
// --------------------------------------------------

const tabs = [
  {
    id: "brands",
    label: "Brands",
    singular: "Brand",
    icon: Tags,
  },
  {
    id: "parties",
    label: "Parties",
    singular: "Party",
    icon: Users,
  },
  {
    id: "expense-heads",
    label: "Expense Heads",
    singular: "Expense Head",
    icon: FolderTree,
  },
  {
    id: "expense-particulars",
    label: "Expense Particulars",
    singular: "Expense Particular",
    icon: ListTree,
  },
];

const endpoints = {
  brands: "/api/brands",
  parties: "/api/parties",
  "expense-heads": "/api/expense-heads",
  "expense-particulars": "/api/expense-particulars",
};

const emptyForm = {
  name: "",
  expenseHeadId: "",
};

const statusLabels = {
  all: "All Status",
  active: "Active Only",
  inactive: "Inactive Only",
};

// --------------------------------------------------
// API HELPER
// --------------------------------------------------

async function apiRequest(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || "Something went wrong"
    );
  }

  return result;
}

// --------------------------------------------------
// STAT CARD
// --------------------------------------------------

function StatCard({ title, value, icon: Icon, color }) {
  return (
    <Card className="rounded-2xl border-slate-200 shadow-sm transition-all hover:shadow-md">
      <CardContent className="flex items-center justify-between p-5">
        <div>
          <p className="text-sm font-medium text-slate-500">
            {title}
          </p>

          <h3 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            {value}
          </h3>
        </div>

        <div
          className={`flex h-12 w-12 items-center justify-center rounded-xl ${color}`}
        >
          <Icon size={23} />
        </div>
      </CardContent>
    </Card>
  );
}

// --------------------------------------------------
// MAIN PAGE
// --------------------------------------------------

export default function ParticularsPage() {
  // Main States

  const [activeTab, setActiveTab] = useState("brands");

  const [data, setData] = useState({
    brands: [],
    parties: [],
    "expense-heads": [],
    "expense-particulars": [],
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Search and Filter States

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // Add / Edit Dialog States

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);

  // Activate / Deactivate States

  const [statusTarget, setStatusTarget] = useState(null);
  const [statusSaving, setStatusSaving] = useState(false);

  // --------------------------------------------------
  // LOAD DATA
  // --------------------------------------------------

  const loadData = useCallback(async () => {
    setLoading(true);

    try {
      const keys = Object.keys(endpoints);

      const results = await Promise.all(
        keys.map((key) =>
          apiRequest(
            `${endpoints[key]}?includeInactive=true`
          )
        )
      );

      const updated = {};

      keys.forEach((key, index) => {
        updated[key] = results[index].data || [];
      });

      setData(updated);
    } catch (error) {
      toast.error(
        error.message || "Failed to load particulars"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // --------------------------------------------------
  // CURRENT DATA
  // --------------------------------------------------

  const currentItems = data[activeTab] || [];

  const filteredItems = useMemo(() => {
    const searchText = search.toLowerCase().trim();

    return currentItems.filter((item) => {
      const matchesSearch =
        item.name?.toLowerCase().includes(searchText) ||
        item.expenseHead?.name
          ?.toLowerCase()
          .includes(searchText);

      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "active" && item.isActive) ||
        (statusFilter === "inactive" && !item.isActive);

      return matchesSearch && matchesStatus;
    });
  }, [currentItems, search, statusFilter]);

  const activeCount = currentItems.filter(
    (item) => item.isActive
  ).length;

  const tabInfo = tabs.find(
    (tab) => tab.id === activeTab
  );

  const TabIcon = tabInfo.icon;

  const columnCount =
    activeTab === "expense-heads" ||
    activeTab === "expense-particulars"
      ? 4
      : 3;

  // --------------------------------------------------
  // SELECTED EXPENSE HEAD
  // --------------------------------------------------

  const selectedExpenseHead = data["expense-heads"].find(
    (head) => head.id === form.expenseHeadId
  );

  const availableExpenseHeads = data["expense-heads"].filter(
    (head) =>
      head.isActive ||
      head.id === form.expenseHeadId
  );

  // --------------------------------------------------
  // TAB CHANGE
  // --------------------------------------------------

  const handleTabChange = (value) => {
    if (!tabs.some((tab) => tab.id === value)) {
      return;
    }

    setActiveTab(value);
    setSearch("");
    setStatusFilter("all");
  };

  // --------------------------------------------------
  // ADD NEW RECORD
  // --------------------------------------------------

  const openAddModal = () => {
    setEditing(null);

    setForm({
      ...emptyForm,
      expenseHeadId:
        data["expense-heads"].find(
          (head) => head.isActive
        )?.id || "",
    });

    setModalOpen(true);
  };

  // --------------------------------------------------
  // EDIT RECORD
  // --------------------------------------------------

  const openEditModal = (item) => {
    setEditing(item);

    setForm({
      name: item.name || "",
      expenseHeadId:
        item.expenseHeadId ||
        item.expenseHead?.id ||
        "",
    });

    setModalOpen(true);
  };

  // --------------------------------------------------
  // CLOSE DIALOG
  // --------------------------------------------------

  const closeModal = () => {
    if (saving) return;

    setModalOpen(false);
    setEditing(null);
    setForm(emptyForm);
  };

  // --------------------------------------------------
  // FORM SUBMIT
  // --------------------------------------------------

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (saving) return;

    const name = form.name.trim();

    if (!name) {
      toast.error("Please enter a name");
      return;
    }

    if (activeTab === "expense-particulars") {
      if (!form.expenseHeadId) {
        toast.error("Please select an expense head");
        return;
      }

      if (!selectedExpenseHead?.isActive) {
        toast.error("Please select an active expense head");
        return;
      }
    }

    const payload = {
      name,
    };

    if (activeTab === "expense-particulars") {
      payload.expenseHeadId = form.expenseHeadId;
    }

    if (editing) {
      payload.id = editing.id;
    }

    setSaving(true);

    try {
      await apiRequest(endpoints[activeTab], {
        method: editing ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      });

      toast.success(
        editing
          ? "Record updated successfully"
          : "Record created successfully"
      );

      setModalOpen(false);
      setEditing(null);
      setForm(emptyForm);

      await loadData();
    } catch (error) {
      toast.error(
        error.message || "Operation failed"
      );
    } finally {
      setSaving(false);
    }
  };

  // --------------------------------------------------
  // OPEN STATUS CONFIRMATION
  // --------------------------------------------------

  const openStatusDialog = (item) => {
    setStatusTarget(item);
  };

  // --------------------------------------------------
  // ACTIVATE / DEACTIVATE RECORD
  // --------------------------------------------------

  const confirmStatusChange = async () => {
    if (!statusTarget || statusSaving) return;

    const item = statusTarget;

    setStatusSaving(true);

    try {
      await apiRequest(endpoints[activeTab], {
        method: "PATCH",
        body: JSON.stringify({
          id: item.id,
          isActive: !item.isActive,
        }),
      });

      toast.success(
        item.isActive
          ? "Record deactivated successfully"
          : "Record activated successfully"
      );

      setStatusTarget(null);

      await loadData();
    } catch (error) {
      toast.error(
        error.message || "Status update failed"
      );
    } finally {
      setStatusSaving(false);
    }
  };

  // --------------------------------------------------
  // PAGE UI
  // --------------------------------------------------

  return (
    <div className="space-y-7 pb-8">

      {/* ==========================================
          PAGE HEADER
      ========================================== */}

      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">

        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">

            <span>Management</span>

            <ChevronRight size={13} />

            <span className="text-indigo-600">
              Particulars
            </span>

          </div>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Particulars Management
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Manage brands, parties and expense categories.
          </p>
        </div>

        <div className="flex items-center gap-2">

          <Button
            variant="outline"
            onClick={loadData}
            disabled={loading}
            className="h-10 gap-2 rounded-xl"
          >
            <RefreshCw
              size={16}
              className={loading ? "animate-spin" : ""}
            />

            Refresh
          </Button>

          <Button
            onClick={openAddModal}
            disabled={loading}
            className="h-10 gap-2 rounded-xl bg-slate-950 px-5 text-white hover:bg-slate-800"
          >
            <Plus size={17} />

            Add New
          </Button>

        </div>
      </div>

      {/* ==========================================
          SUMMARY CARDS
      ========================================== */}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

        <StatCard
          title="Total Brands"
          value={data.brands.length}
          icon={Tags}
          color="bg-blue-50 text-blue-600"
        />

        <StatCard
          title="Total Parties"
          value={data.parties.length}
          icon={Users}
          color="bg-emerald-50 text-emerald-600"
        />

        <StatCard
          title="Expense Heads"
          value={data["expense-heads"].length}
          icon={FolderTree}
          color="bg-amber-50 text-amber-600"
        />

        <StatCard
          title="Expense Particulars"
          value={data["expense-particulars"].length}
          icon={Layers}
          color="bg-violet-50 text-violet-600"
        />

      </div>

      {/* ==========================================
          MAIN CONTENT CARD
      ========================================== */}

      <Card className="gap-0 overflow-hidden rounded-2xl border-slate-200 py-0 shadow-sm">

        {/* ======================================
            NAVIGATION TABS
        ====================================== */}

        {/* NAVIGATION TABS */}

<div className="border-b border-slate-200 px-4 py-4 sm:px-6">

  <Tabs
    value={activeTab}
    onValueChange={handleTabChange}
  >

    <TabsList className="grid !h-auto w-full grid-cols-4 gap-2 bg-transparent !p-0 !border-0 !shadow-none"
>

      {tabs.map((tab) => {
        const Icon = tab.icon;

        return (
          <TabsTrigger
            key={tab.id}
            value={tab.id}
           className={`
  flex h-10 w-full min-w-0
  items-center justify-center gap-2
  whitespace-nowrap
  !rounded-xl !border-0
  px-4 py-2
  text-sm font-semibold
  !shadow-none
  transition-all duration-200
  after:hidden
  ${
    activeTab === tab.id
      ? "!bg-slate-950 !text-white hover:!bg-slate-900"
      : "!bg-transparent !text-slate-500 hover:!bg-slate-100 hover:!text-slate-900"
  }
`}
          >
            <Icon
              size={17}
              className={
                activeTab === tab.id
                  ? "!text-white"
                  : "text-current"
              }
            />

            {tab.label}

          </TabsTrigger>
        );
      })}

    </TabsList>

  </Tabs>

</div>

        {/* ======================================
            TABLE HEADER AND FILTERS
        ====================================== */}

        <div className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:px-6">

          {/* SECTION TITLE */}

          <div>

            <div className="flex items-center gap-2">

              <TabIcon
                size={20}
                className="text-indigo-600"
              />

              <h2 className="font-bold text-slate-900">
                {tabInfo.label}
              </h2>

            </div>

            <p className="mt-1 text-xs text-slate-500">
              {activeCount} active records ·{" "}
              {currentItems.length} total records
            </p>

          </div>

          {/* ==================================
              SEARCH AND STATUS FILTER
              SINGLE FILTER ONLY
          ================================== */}

          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">

            {/* SEARCH INPUT */}

            <div className="relative w-full sm:w-56">

              <Search
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <Input
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                placeholder="Search records..."
                aria-label="Search records"
                className="!h-10 w-full rounded-xl border-slate-200 bg-slate-50 pl-9 text-sm text-slate-700 shadow-none transition-all focus-visible:border-indigo-400 focus-visible:ring-2 focus-visible:ring-indigo-100"
              />

            </div>

            {/* STATUS DROPDOWN */}

            <Select
              value={statusFilter}
              onValueChange={(value) =>
                setStatusFilter(value ?? "all")
              }
            >

              <SelectTrigger
                aria-label="Filter by status"
                className="!h-10 w-full rounded-xl border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 shadow-none transition-all focus-visible:border-indigo-400 focus-visible:ring-2 focus-visible:ring-indigo-100 sm:w-[155px]"
              >

                <SelectValue placeholder="All Status">
                  {statusLabels[statusFilter] || "All Status"}
                </SelectValue>

              </SelectTrigger>

              <SelectContent className="rounded-xl">

                <SelectItem value="all">
                  All Status
                </SelectItem>

                <SelectItem value="active">
                  Active Only
                </SelectItem>

                <SelectItem value="inactive">
                  Inactive Only
                </SelectItem>

              </SelectContent>

            </Select>

          </div>

        </div>

        {/* ======================================
            TABLE
        ====================================== */}

        <div className="overflow-x-auto">

          <Table className="min-w-[650px]">

            <TableHeader className="bg-slate-50">

              <TableRow className="border-y border-slate-100 hover:bg-slate-50">

                <TableHead className="h-12 px-6 font-semibold text-slate-500">
                  Name
                </TableHead>

                {activeTab === "expense-heads" && (
                  <TableHead className="font-semibold text-slate-500">
                    Particulars
                  </TableHead>
                )}

                {activeTab === "expense-particulars" && (
                  <TableHead className="font-semibold text-slate-500">
                    Expense Head
                  </TableHead>
                )}

                <TableHead className="font-semibold text-slate-500">
                  Status
                </TableHead>

                <TableHead className="px-6 text-right font-semibold text-slate-500">
                  Actions
                </TableHead>

              </TableRow>

            </TableHeader>

            <TableBody>

              {/* LOADING STATE */}

              {loading ? (

                <TableRow>

                  <TableCell
                    colSpan={columnCount}
                    className="h-48 text-center"
                  >

                    <RefreshCw
                      size={25}
                      className="mx-auto mb-3 animate-spin text-indigo-500"
                    />

                    <p className="text-sm text-slate-500">
                      Loading records...
                    </p>

                  </TableCell>

                </TableRow>

              ) : filteredItems.length === 0 ? (

                /* EMPTY STATE */

                <TableRow>

                  <TableCell
                    colSpan={columnCount}
                    className="h-64 text-center"
                  >

                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">

                      <Database size={25} />

                    </div>

                    <p className="mt-4 font-semibold text-slate-700">
                      No records found
                    </p>

                    <p className="mt-1 text-xs text-slate-400">
                      Add a new record or change your search.
                    </p>

                    {(search || statusFilter !== "all") && (

                      <Button
                        variant="link"
                        size="sm"
                        onClick={() => {
                          setSearch("");
                          setStatusFilter("all");
                        }}
                        className="mt-2 text-indigo-600"
                      >
                        Clear Filters
                      </Button>

                    )}

                  </TableCell>

                </TableRow>

              ) : (

                /* DATA ROWS */

                filteredItems.map((item, index) => (

                  <TableRow
                    key={item.id}
                    className="transition-colors hover:bg-slate-50/80"
                  >

                    {/* NAME */}

                    <TableCell className="px-6 py-4">

                      <div className="flex items-center gap-3">

                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-xs font-bold text-slate-500">
                          {String(index + 1).padStart(2, "0")}
                        </span>

                        <span className="font-semibold text-slate-800">
                          {item.name}
                        </span>

                      </div>

                    </TableCell>

                    {/* EXPENSE HEAD PARTICULARS COUNT */}

                    {activeTab === "expense-heads" && (

                      <TableCell className="text-slate-500">

                        <Badge
                          variant="secondary"
                          className="rounded-lg bg-slate-100 font-medium text-slate-600"
                        >
                          {item._count?.particulars ?? 0} items
                        </Badge>

                      </TableCell>

                    )}

                    {/* EXPENSE PARTICULAR HEAD */}

                    {activeTab === "expense-particulars" && (

                      <TableCell>

                        <Badge
                          variant="outline"
                          className="rounded-lg border-amber-200 bg-amber-50 text-amber-700"
                        >
                          {item.expenseHead?.name ||
                            data["expense-heads"].find(
                              (head) =>
                                head.id === item.expenseHeadId
                            )?.name ||
                            "Unknown"}
                        </Badge>

                      </TableCell>

                    )}

                    {/* STATUS BADGE */}

                    <TableCell>

                      <Badge
                        variant="outline"
                        className={
                          item.isActive
                            ? "gap-1.5 rounded-full border-emerald-100 bg-emerald-50 px-3 py-1 text-emerald-700"
                            : "gap-1.5 rounded-full border-slate-200 bg-slate-100 px-3 py-1 text-slate-500"
                        }
                      >

                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            item.isActive
                              ? "bg-emerald-500"
                              : "bg-slate-400"
                          }`}
                        />

                        {item.isActive ? "Active" : "Inactive"}

                      </Badge>

                    </TableCell>

                    {/* ACTION BUTTONS */}

                    <TableCell className="px-6">

                      <div className="flex justify-end gap-2">

                        {/* EDIT BUTTON */}

                        <Button
                          variant="outline"
                          size="icon"
                          title="Edit"
                          aria-label={`Edit ${item.name}`}
                          onClick={() => openEditModal(item)}
                          className="h-9 w-9 rounded-lg border-slate-200 text-slate-500 hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600"
                        >
                          <Pencil size={15} />
                        </Button>

                        {/* ACTIVATE / DEACTIVATE BUTTON */}

                        <Button
                          variant="outline"
                          size="icon"
                          title={
                            item.isActive
                              ? "Deactivate"
                              : "Activate"
                          }
                          aria-label={
                            item.isActive
                              ? `Deactivate ${item.name}`
                              : `Activate ${item.name}`
                          }
                          disabled={statusSaving}
                          onClick={() =>
                            openStatusDialog(item)
                          }
                          className={`h-9 w-9 rounded-lg ${
                            item.isActive
                              ? "border-red-100 text-red-500 hover:bg-red-50 hover:text-red-600"
                              : "border-emerald-100 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700"
                          }`}
                        >
                          <Power size={15} />
                        </Button>

                      </div>

                    </TableCell>

                  </TableRow>

                ))

              )}

            </TableBody>

          </Table>

        </div>

        {/* ======================================
            TABLE FOOTER
        ====================================== */}

        <div className="flex flex-col justify-between gap-2 border-t border-slate-100 px-6 py-4 text-xs text-slate-400 sm:flex-row">

          <span>
            Showing {filteredItems.length} of{" "}
            {currentItems.length} records
          </span>

          <span>
            XO Cashbook · Management
          </span>

        </div>

      </Card>

      {/* ==========================================
          ADD / EDIT DIALOG
      ========================================== */}

      <Dialog
        open={modalOpen}
        onOpenChange={(open) => {
          if (!open) {
            closeModal();
          } else {
            setModalOpen(true);
          }
        }}
      >

        <DialogContent className="w-[calc(100%-2rem)] rounded-2xl sm:max-w-md">

          <DialogHeader>

            <DialogTitle className="text-lg font-bold text-slate-900">
              {editing
                ? `Edit ${tabInfo.singular}`
                : `Add New ${tabInfo.singular}`}
            </DialogTitle>

            <DialogDescription>
              {editing
                ? "Update the existing information."
                : `Create a new ${tabInfo.singular.toLowerCase()} record.`}
            </DialogDescription>

          </DialogHeader>

          <form
            onSubmit={handleSubmit}
            className="space-y-5 pt-2"
          >

            {/* NAME INPUT */}

            <div className="space-y-2">

              <Label htmlFor="record-name">

                {tabInfo.singular} Name

                <span className="ml-1 text-red-500">
                  *
                </span>

              </Label>

              <Input
                id="record-name"
                autoFocus
                required
                disabled={saving}
                maxLength={
                  activeTab === "parties" ||
                  activeTab === "expense-particulars"
                    ? 150
                    : 100
                }
                value={form.name}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    name: event.target.value,
                  }))
                }
                placeholder="Enter name..."
                className="h-11 rounded-xl border-slate-200"
              />

            </div>

            {/* ==================================
                EXPENSE HEAD SELECT
                CONTROLLED VALUE
                DISPLAY NAME INSTEAD OF ID
            ================================== */}

            {activeTab === "expense-particulars" && (

              <div className="space-y-2">

                <Label htmlFor="expense-head">

                  Expense Head

                  <span className="ml-1 text-red-500">
                    *
                  </span>

                </Label>

                <Select
                  value={form.expenseHeadId || null}
                  disabled={saving}
                  onValueChange={(value) =>
                    setForm((prev) => ({
                      ...prev,
                      expenseHeadId: value ?? "",
                    }))
                  }
                >

                  <SelectTrigger
                    id="expense-head"
                    className="!h-11 w-full rounded-xl border-slate-200 bg-white px-3 text-sm text-slate-700 shadow-none focus-visible:border-indigo-400 focus-visible:ring-2 focus-visible:ring-indigo-100"
                  >

                    <SelectValue placeholder="Select Expense Head">

                      {selectedExpenseHead
                        ? `${selectedExpenseHead.name}${
                            selectedExpenseHead.isActive
                              ? ""
                              : " (Inactive)"
                          }`
                        : "Select Expense Head"}

                    </SelectValue>

                  </SelectTrigger>

                  <SelectContent className="rounded-xl">

                    {availableExpenseHeads.map((head) => (

                      <SelectItem
                        key={head.id}
                        value={head.id}
                        disabled={!head.isActive}
                      >
                        {head.name}

                        {!head.isActive ? " (Inactive)" : ""}

                      </SelectItem>

                    ))}

                  </SelectContent>

                </Select>

                {/* NO ACTIVE EXPENSE HEAD */}

                {!data["expense-heads"].some(
                  (head) => head.isActive
                ) && (

                  <p className="flex items-center gap-2 text-xs text-red-500">

                    <AlertCircle size={14} />

                    Please create an active Expense Head first.

                  </p>

                )}

                {/* INACTIVE EXPENSE HEAD WARNING */}

                {selectedExpenseHead &&
                  !selectedExpenseHead.isActive && (

                    <p className="flex items-center gap-2 text-xs text-amber-600">

                      <AlertCircle size={14} />

                      Please select an active Expense Head.

                    </p>

                  )}

              </div>

            )}

            {/* ==================================
                FORM FOOTER
            ================================== */}

            <DialogFooter className="gap-2 border-t border-slate-100 pt-5 sm:gap-2">

              <Button
                type="button"
                variant="outline"
                onClick={closeModal}
                disabled={saving}
                className="rounded-xl"
              >
                Cancel
              </Button>

              <Button
                type="submit"
                disabled={
                  saving ||
                  !form.name.trim() ||
                  (activeTab === "expense-particulars" &&
                    !selectedExpenseHead?.isActive)
                }
                className="gap-2 rounded-xl bg-slate-950 text-white hover:bg-slate-800"
              >

                {saving ? (

                  <>
                    <RefreshCw
                      size={15}
                      className="animate-spin"
                    />

                    Saving...
                  </>

                ) : (

                  <>
                    {editing ? (
                      <Pencil size={15} />
                    ) : (
                      <Plus size={16} />
                    )}

                    {editing
                      ? "Save Changes"
                      : "Create Record"}
                  </>

                )}

              </Button>

            </DialogFooter>

          </form>

        </DialogContent>

      </Dialog>

      {/* ==========================================
          ACTIVATE / DEACTIVATE ALERT DIALOG
      ========================================== */}

      <AlertDialog
        open={!!statusTarget}
        onOpenChange={(open) => {
          if (!open && !statusSaving) {
            setStatusTarget(null);
          }
        }}
      >

        <AlertDialogContent className="w-[calc(100%-2rem)] rounded-2xl sm:max-w-[425px]">

          <AlertDialogHeader>

            {/* STATUS ICON */}

            <div
              className={`mb-2 flex h-12 w-12 items-center justify-center rounded-xl ${
                statusTarget?.isActive
                  ? "bg-red-50"
                  : "bg-emerald-50"
              }`}
            >

              <Power
                size={22}
                className={
                  statusTarget?.isActive
                    ? "text-red-600"
                    : "text-emerald-600"
                }
              />

            </div>

            {/* ALERT TITLE */}

            <AlertDialogTitle className="text-lg font-bold">

              {statusTarget?.isActive
                ? "Deactivate Record?"
                : "Activate Record?"}

            </AlertDialogTitle>

            {/* ALERT DESCRIPTION */}

            <AlertDialogDescription className="text-sm leading-6">

              Are you sure you want to{" "}

              <span className="font-semibold text-slate-900">

                {statusTarget?.isActive
                  ? "deactivate"
                  : "activate"}

              </span>

              {" "}

              <span className="font-semibold text-slate-900">
                "{statusTarget?.name}"
              </span>

              ?

              <span
                className={`mt-4 block rounded-xl border p-3 text-xs leading-5 ${
                  statusTarget?.isActive
                    ? "border-amber-200 bg-amber-50 text-amber-700"
                    : "border-emerald-200 bg-emerald-50 text-emerald-700"
                }`}
              >

                {statusTarget?.isActive
                  ? "This record will be marked as inactive. Existing transaction history will remain preserved. You can reactivate this record at any time."
                  : "This record will be marked as active and can be made available for new transactions."}

              </span>

            </AlertDialogDescription>

          </AlertDialogHeader>

          {/* ALERT FOOTER */}

          <AlertDialogFooter>

            <AlertDialogCancel
              disabled={statusSaving}
              className="rounded-xl"
            >
              Cancel
            </AlertDialogCancel>

            <AlertDialogAction
              disabled={statusSaving}
              onClick={(event) => {
                event.preventDefault();
                confirmStatusChange();
              }}
              className={`rounded-xl text-white ${
                statusTarget?.isActive
                  ? "bg-red-600 hover:bg-red-700"
                  : "bg-slate-950 hover:bg-slate-800"
              }`}
            >

              {statusSaving ? (

                <span className="flex items-center gap-2">

                  <RefreshCw
                    size={14}
                    className="animate-spin"
                  />

                  Processing...

                </span>

              ) : (

                statusTarget?.isActive
                  ? "Deactivate"
                  : "Activate"

              )}

            </AlertDialogAction>

          </AlertDialogFooter>

        </AlertDialogContent>

      </AlertDialog>

    </div>
  );
}