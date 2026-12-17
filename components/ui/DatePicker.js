
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";

// ==========================================
// DATE HELPERS
// ==========================================

function makeDate(year, month, day = 1) {
  const date = new Date(0);
  date.setHours(12, 0, 0, 0);
  date.setFullYear(year, month, day);
  date.setHours(0, 0, 0, 0);
  return date;
}

function toISO(date) {
  return (
    `${String(date.getFullYear()).padStart(4, "0")}-` +
    `${String(date.getMonth() + 1).padStart(2, "0")}-` +
    `${String(date.getDate()).padStart(2, "0")}`
  );
}

function parseISO(value) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = makeDate(year, month - 1, day);

  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  )
    ? date
    : null;
}

function formatDate(value) {
  const date = parseISO(value);

  if (!date) return "";

  return `${String(date.getDate()).padStart(2, "0")}/${String(
    date.getMonth() + 1
  ).padStart(2, "0")}/${date.getFullYear()}`;
}

function parseDisplay(value) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(
    value.trim()
  );

  if (!match) return "";

  const [, day, month, year] = match;
  const date = parseISO(`${year}-${month}-${day}`);

  return date ? toISO(date) : "";
}

// ==========================================
// DATE PICKER
// ==========================================

export default function DatePicker({
  value = "",
  onChange,
  min,
  max,
  required = false,
  disabled = false,
  className = "",
  placeholder = "DD/MM/YYYY",
}) {
  const rootRef = useRef(null);
  const popupRef = useRef(null);

  const selectedDate = parseISO(value);

  // ========================================
  // STATES
  // ========================================

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(formatDate(value));

  // Fixed initial values prevent hydration mismatch.
  const [viewMonth, setViewMonth] = useState(
    () => selectedDate || makeDate(2000, 0, 1)
  );

  const [yearDraft, setYearDraft] = useState(
    String((selectedDate || makeDate(2000, 0, 1)).getFullYear())
  );

  const [popupPosition, setPopupPosition] = useState(null);

  // Current date is calculated only after mounting.
  const [todayDate, setTodayDate] = useState(null);
  const [todayISO, setTodayISO] = useState("");

  // ========================================
  // INITIALIZE TODAY
  // ========================================

  useEffect(() => {
    const now = new Date();

    const currentDate = makeDate(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    );

    setTodayDate(currentDate);
    setTodayISO(toISO(currentDate));
  }, []);

  // ========================================
  // SYNC VALUES
  // ========================================

  useEffect(() => {
    setDraft(formatDate(value));
  }, [value]);

  useEffect(() => {
    setYearDraft(String(viewMonth.getFullYear()));
  }, [viewMonth]);

  // ========================================
  // OUTSIDE CLICK & ESCAPE
  // ========================================

  useEffect(() => {
    if (!open) return;

    function handleOutside(event) {
      if (
        rootRef.current?.contains(event.target) ||
        popupRef.current?.contains(event.target)
      ) {
        return;
      }

      setOpen(false);
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("pointerdown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  // ========================================
  // SMART POPUP POSITIONING
  // ========================================

  useEffect(() => {
    if (!open) {
      setPopupPosition(null);
      return;
    }

    function updatePosition() {
      const anchor = rootRef.current;
      const popup = popupRef.current;

      if (!anchor || !popup) return;

      const rect = anchor.getBoundingClientRect();

      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;

      const gap = 8;
      const margin = 12;

      const width = Math.min(304, viewportWidth - margin * 2);

      const spaceAbove = Math.max(
        0,
        rect.top - gap - margin
      );

      const spaceBelow = Math.max(
        0,
        viewportHeight - rect.bottom - gap - margin
      );

      const availableSpace = Math.max(
        spaceAbove,
        spaceBelow
      );

      const maxHeight = Math.max(
        180,
        Math.min(
          availableSpace,
          viewportHeight - margin * 2
        )
      );

      const measuredHeight =
        popup.getBoundingClientRect().height || 360;

      const popupHeight = Math.min(
        measuredHeight,
        maxHeight
      );

      const showAbove =
        spaceBelow < popupHeight &&
        spaceAbove > spaceBelow;

      let top = showAbove
        ? rect.top - popupHeight - gap
        : rect.bottom + gap;

      const maxTop = Math.max(
        margin,
        viewportHeight - popupHeight - margin
      );

      top = Math.max(
        margin,
        Math.min(top, maxTop)
      );

      const maxLeft = Math.max(
        margin,
        viewportWidth - width - margin
      );

      const left = Math.max(
        margin,
        Math.min(rect.left, maxLeft)
      );

      setPopupPosition({
        top,
        left,
        width,
        maxHeight,
      });
    }

    updatePosition();

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, viewMonth]);

  // ========================================
  // MONTH NAMES
  // ========================================

  const monthNames = useMemo(
    () =>
      Array.from({ length: 12 }, (_, index) =>
        new Intl.DateTimeFormat("en", {
          month: "long",
        }).format(makeDate(2026, index, 1))
      ),
    []
  );

  // ========================================
  // CHANGE MONTH
  // ========================================

  function changeMonth(amount) {
    const nextMonth = makeDate(
      viewMonth.getFullYear(),
      viewMonth.getMonth() + amount,
      1
    );

    if (
      nextMonth.getFullYear() < 1 ||
      nextMonth.getFullYear() > 9999
    ) {
      return;
    }

    setViewMonth(nextMonth);
  }

  // ========================================
  // CHANGE YEAR
  // ========================================

  function changeYear() {
    const year = Number(yearDraft);

    if (
      !Number.isInteger(year) ||
      year < 1 ||
      year > 9999
    ) {
      setYearDraft(String(viewMonth.getFullYear()));
      return;
    }

    setViewMonth(
      makeDate(year, viewMonth.getMonth(), 1)
    );
  }

  // ========================================
  // CALENDAR DAYS
  // ========================================

  const calendarDays = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();

    const firstDay = makeDate(year, month, 1).getDay();

    const totalDays = makeDate(
      year,
      month + 1,
      0
    ).getDate();

    const totalCells =
      Math.ceil((firstDay + totalDays) / 7) * 7;

    return Array.from({ length: totalCells }, (_, index) => {
      const day = index - firstDay + 1;

      return day > 0 && day <= totalDays
        ? makeDate(year, month, day)
        : null;
    });
  }, [viewMonth]);

  // ========================================
  // DATE VALIDATION
  // ========================================

  function isAllowed(date) {
    const iso = toISO(date);

    return (
      (!min || iso >= min) &&
      (!max || iso <= max)
    );
  }

  // ========================================
  // SELECT DATE
  // ========================================

  function selectDate(date) {
    if (!isAllowed(date)) return;

    const iso = toISO(date);

    onChange?.(iso);
    setDraft(formatDate(iso));
    setOpen(false);
  }

  // ========================================
  // INPUT HANDLING
  // ========================================

  function handleInputChange(event) {
    const text = event.target.value;

    setDraft(text);

    if (!text) {
      onChange?.("");
      return;
    }

    const iso = parseDisplay(text);

    if (
      iso &&
      (!min || iso >= min) &&
      (!max || iso <= max)
    ) {
      onChange?.(iso);
    }
  }

  function handleBlur(event) {
    if (
      rootRef.current?.contains(event.relatedTarget) ||
      popupRef.current?.contains(event.relatedTarget)
    ) {
      return;
    }

    const iso = parseDisplay(draft);

    if (
      iso &&
      (!min || iso >= min) &&
      (!max || iso <= max)
    ) {
      onChange?.(iso);
      setDraft(formatDate(iso));
    } else {
      setDraft(formatDate(value));
    }
  }

  // ========================================
  // OPEN CALENDAR
  // ========================================

  function openCalendar() {
    if (disabled) return;

    const dateToShow =
      selectedDate ||
      parseISO(parseDisplay(draft)) ||
      todayDate ||
      makeDate(2000, 0, 1);

    setViewMonth(dateToShow);
    setPopupPosition(null);
    setOpen(true);
  }

  function toggleCalendar() {
    if (open) {
      setOpen(false);
    } else {
      openCalendar();
    }
  }

  // ========================================
  // RENDER
  // ========================================

  return (
    <div ref={rootRef} className="relative w-full">

      {/* DATE INPUT */}

      <div className="relative">

        <input
          type="text"
          value={draft}
          onChange={handleInputChange}
          onBlur={handleBlur}
          onFocus={() => {
            if (!disabled && !open) {
              openCalendar();
            }
          }}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          pattern="[0-9]{2}/[0-9]{2}/[0-9]{4}"
          title="Enter date as DD/MM/YYYY"
          autoComplete="off"
          className={`w-full pr-10 ${
            className ||
            "h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm"
          } outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:cursor-not-allowed disabled:bg-slate-100`}
        />

        <button
          type="button"
          disabled={disabled}
          onClick={toggleCalendar}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-indigo-600 disabled:opacity-40"
          aria-label="Open calendar"
        >
          <CalendarDays size={18} />
        </button>

      </div>

      {/* CALENDAR POPUP */}

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popupRef}
            style={{
              position: "fixed",
              top: popupPosition?.top ?? 0,
              left: popupPosition?.left ?? 0,
              width: popupPosition?.width ?? 304,
              maxHeight: popupPosition
                ? `${popupPosition.maxHeight}px`
                : "calc(100vh - 24px)",
              overflowY: "auto",
              visibility: popupPosition ? "visible" : "hidden",
              zIndex: 10000,
            }}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl shadow-slate-900/15"
            role="dialog"
            aria-label="Date picker"
          >

            {/* HEADER */}

            <div className="mb-4 flex items-center justify-between gap-2">

              <div className="flex min-w-0 items-center gap-2">

                {/* MONTH SELECT */}

                <select
                  value={viewMonth.getMonth()}
                  onChange={(event) =>
                    setViewMonth(
                      makeDate(
                        viewMonth.getFullYear(),
                        Number(event.target.value),
                        1
                      )
                    )
                  }
                  className="min-w-0 max-w-[130px] cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-sm font-bold text-slate-800 outline-none focus:border-indigo-500"
                  aria-label="Select month"
                >
                  {monthNames.map((month, index) => (
                    <option key={month} value={index}>
                      {month}
                    </option>
                  ))}
                </select>

                {/* YEAR INPUT */}

                <input
                  type="number"
                  min="1"
                  max="9999"
                  value={yearDraft}
                  onChange={(event) =>
                    setYearDraft(event.target.value)
                  }
                  onBlur={changeYear}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      changeYear();
                    }
                  }}
                  className="w-[76px] rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-center text-sm font-bold text-slate-800 outline-none focus:border-indigo-500"
                  aria-label="Select year"
                />

              </div>

              {/* NAVIGATION & CLOSE */}

              <div className="flex shrink-0 items-center gap-1">

                <button
                  type="button"
                  onClick={() => changeMonth(-1)}
                  className="rounded-lg p-2 text-slate-500 transition hover:bg-indigo-50 hover:text-indigo-600"
                  aria-label="Previous month"
                >
                  <ChevronLeft size={17} />
                </button>

                <button
                  type="button"
                  onClick={() => changeMonth(1)}
                  className="rounded-lg p-2 text-slate-500 transition hover:bg-indigo-50 hover:text-indigo-600"
                  aria-label="Next month"
                >
                  <ChevronRight size={17} />
                </button>

                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="ml-1 rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                  aria-label="Close calendar"
                >
                  <X size={17} />
                </button>

              </div>

            </div>

            {/* WEEK DAYS */}

            <div className="mb-2 grid grid-cols-7 text-center">
              {["S", "M", "T", "W", "T", "F", "S"].map(
                (day, index) => (
                  <span
                    key={index}
                    className="py-2 text-[11px] font-bold text-slate-400"
                  >
                    {day}
                  </span>
                )
              )}
            </div>

            {/* DATES */}

            <div className="grid grid-cols-7 gap-y-1">

              {calendarDays.map((date, index) => {

                if (!date) {
                  return <div key={index} />;
                }

                const iso = toISO(date);
                const isSelected = iso === value;
                const isToday = iso === todayISO;
                const allowed = isAllowed(date);

                return (
                  <button
                    key={iso}
                    type="button"
                    disabled={!allowed}
                    onClick={() => selectDate(date)}
                    aria-pressed={isSelected}
                    aria-label={iso}
                    className={`mx-auto flex h-9 w-9 items-center justify-center rounded-lg text-xs font-semibold transition
                      ${
                        isSelected
                          ? "bg-indigo-600 text-white shadow-md shadow-indigo-200"
                          : isToday
                            ? "border border-indigo-300 bg-indigo-50 font-bold text-indigo-700"
                            : "text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                      }
                      ${
                        !allowed
                          ? "cursor-not-allowed opacity-25"
                          : ""
                      }
                    `}
                  >
                    {date.getDate()}
                  </button>
                );
              })}

            </div>

            {/* FOOTER */}

            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">

              <button
                type="button"
                onClick={() => {
                  onChange?.("");
                  setDraft("");
                  setOpen(false);
                }}
                className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-500 transition hover:bg-rose-50 hover:text-rose-600"
              >
                Clear
              </button>

              <button
                type="button"
                disabled={!todayDate || !isAllowed(todayDate)}
                onClick={() => {
                  if (todayDate) {
                    selectDate(todayDate);
                  }
                }}
                className="rounded-lg bg-indigo-50 px-4 py-2 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Today
              </button>

            </div>

          </div>,
          document.body
        )}

    </div>
  );
}
