
"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";

import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import Footer from "./Footer";

export default function AppShell({ children }) {
  const pathname = usePathname() || "/";

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const closeMobileMenu = () => setMobileOpen(false);

  return (
    <div className="min-h-screen bg-[#f6f8fb] text-slate-900">
      {/* MOBILE OVERLAY */}
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={closeMobileMenu}
          className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[2px] lg:hidden"
        />
      )}

      <div className="flex min-h-screen">
        <Sidebar
          pathname={pathname}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((prev) => !prev)}
          mobileOpen={mobileOpen}
          onClose={closeMobileMenu}
        />

        <div className="flex min-h-screen min-w-0 flex-1 flex-col">
          <Topbar
            pathname={pathname}
            collapsed={collapsed}
            onToggleSidebar={() => setCollapsed((prev) => !prev)}
            onOpenMobileMenu={() => setMobileOpen(true)}
          />

          <main className="mx-auto w-full max-w-[1680px] flex-1 px-4 py-5 sm:px-6 sm:py-7 xl:px-8">
            {children}
          </main>

          <Footer />
        </div>
      </div>
    </div>
  );
}
