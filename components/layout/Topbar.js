
    "use client";

    import {
    Menu,
    PanelLeftClose,
    PanelLeftOpen,
    Search,
    Bell,
    ChevronRight,
    } from "lucide-react";

    import { Button } from "@/components/ui/button";
    import { Input } from "@/components/ui/input";

    const pages = [
    { href: "/", title: "Dashboard" },
    { href: "/accounts", title: "Accounts" },
    { href: "/transactions", title: "Transactions" },
    { href: "/transfers", title: "Transfers" },
    { href: "/calendar", title: "Cashbook Calendar" },
    ];

    export default function Topbar({
    pathname,
    collapsed,
    onToggleSidebar,
    onOpenMobileMenu,
    }) {
    const currentPage =
        pages.find((page) =>
        page.href === "/"
            ? pathname === "/"
            : pathname === page.href ||
            pathname.startsWith(`${page.href}/`)
        ) || { title: "XO Cashbook" };

    return (
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-slate-200/80 bg-white/95 px-3 backdrop-blur-xl sm:h-[76px] sm:px-6 lg:px-8">

        {/* LEFT SECTION */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">

                {/* MOBILE MENU */}
        <button
        type="button"
        onClick={() => onOpenMobileMenu?.()}
        className="relative z-10 flex h-11 w-11 shrink-0 touch-manipulation items-center justify-center rounded-xl text-slate-700 transition hover:bg-slate-100 active:bg-slate-200 lg:hidden"
        aria-label="Open navigation menu"
        >
        <Menu size={23} strokeWidth={2} />
        </button>   

            {/* DESKTOP SIDEBAR TOGGLE */}
            <Button
            variant="ghost"
            size="icon"
            onClick={onToggleSidebar}
            className="hidden shrink-0 rounded-xl lg:inline-flex"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
            {collapsed ? (
                <PanelLeftOpen size={19} />
            ) : (
                <PanelLeftClose size={19} />
            )}
            </Button>

            {/* PAGE TITLE */}
            <div className="min-w-0">

            <div className="mb-1 hidden items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 sm:flex">
                <span>Workspace</span>
                <ChevronRight size={12} />

                <span className="truncate text-indigo-600">
                {currentPage.title}
                </span>
            </div>

            <h1 className="truncate text-sm font-bold text-slate-900 sm:text-base">
                {currentPage.title}
            </h1>

            </div>
        </div>

        {/* RIGHT SECTION */}
        <div className="ml-2 flex shrink-0 items-center gap-1 sm:gap-3">

            {/* GLOBAL SEARCH */}
            <div className="relative hidden w-48 lg:block xl:w-64">
            <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <Input
                disabled
                placeholder="Global search coming soon"
                className="h-10 rounded-xl border-slate-200 bg-slate-50 pl-9 text-xs shadow-none"
            />
            </div>

            {/* NOTIFICATIONS */}
            <Button
            variant="ghost"
            size="icon"
            disabled
            title="Notifications coming soon"
            className="relative shrink-0 rounded-xl text-slate-500"
            aria-label="Notifications coming soon"
            >
            <Bell size={19} />
            </Button>

            {/* WORKSPACE PROFILE */}
            <div className="flex shrink-0 items-center gap-2 border-l border-slate-200 pl-2 sm:pl-3">

            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white shadow-sm">
                XO
            </div>

            <div className="hidden xl:block">
                <p className="text-xs font-bold text-slate-800">
                XO Workspace
                </p>

                <p className="text-[10px] text-slate-400">
                Financial Management
                </p>
            </div>

            </div>
        </div>
        </header>
    );
    }
