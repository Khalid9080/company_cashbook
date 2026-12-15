
export default function Footer() {
  return (
    <footer className="mt-auto border-t border-slate-200/80 bg-white px-4 py-4 sm:px-6 lg:px-8">
      <div className="flex flex-col items-center justify-between gap-2 text-center sm:flex-row sm:text-left">
        <p className="text-[11px] font-medium text-slate-400">
          © XO Cashbook. All rights reserved.
        </p>

        <p className="text-[11px] text-slate-400">
          Financial Management Workspace
        </p>
      </div>
    </footer>
  );
}
