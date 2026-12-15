
import { NextResponse } from "next/server";
import prisma from "../../../../lib/prisma";

// export const dynamic = "force-dynamic";
// export const revalidate = 0;

// ==================================================
// HELPERS
// ==================================================

const DAY_MS = 24 * 60 * 60 * 1000;

function isValidMonth(value) {
  return (
    typeof value === "string" &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(value) &&
    Number(value.slice(0, 4)) >= 1000
  );
}

function toPaisa(value) {
  const raw =
    value && typeof value.toFixed === "function"
      ? value.toFixed(2)
      : String(value ?? "0");

  const match = raw.trim().match(/^(-?)(\d+)(?:\.(\d{1,2}))?$/);

  if (!match) {
    throw new Error(`Invalid monetary value: ${raw}`);
  }

  const whole = BigInt(match[2]);
  const fraction = BigInt((match[3] || "").padEnd(2, "0"));

  const result = whole * 100n + fraction;

  return match[1] === "-" ? -result : result;
}

function formatMoney(paisa) {
  const negative = paisa < 0n;
  const absolute = negative ? -paisa : paisa;

  const whole = absolute / 100n;
  const fraction = (absolute % 100n).toString().padStart(2, "0");

  return `${negative ? "-" : ""}${whole}.${fraction}`;
}

function formatDate(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new Error("Invalid database date.");
  }

  return date.toISOString().slice(0, 10);
}

function getDayOfWeek(date) {
  return new Date(`${date}T00:00:00.000Z`).getUTCDay();
}

function generateCalendarDates(startDate, nextMonthDate) {
  const dates = [];
  const current = new Date(startDate);

  while (current < nextMonthDate) {
    dates.push(formatDate(current));
    current.setUTCDate(current.getUTCDate() + 1);
  }

  return dates;
}

function emptyDailySummary(date) {
  return {
    date,
    dayOfWeek: getDayOfWeek(date),
    status: "NOT_OPENED",
    isAccountOpen: false,
    openingBalance: null,
    accountOpeningBalance: null,
    totalReceived: "0.00",
    totalPayment: "0.00",
    transferIn: "0.00",
    transferOut: "0.00",
    netMovement: null,
    closingBalance: null,
    entryCount: 0,
    transactionCount: 0,
    hasTransactions: false,
    hasEntries: false,
  };
}

function accountResponse(account) {
  return {
    id: account.id,
    name: account.name,
    accountType: account.accountType,
    isActive: account.isActive,
    openingDate: formatDate(account.openingDate),
    openingBalance: formatMoney(toPaisa(account.openingBalance)),
    openingBalanceVerified: account.openingBalanceVerified,
    verificationStatus: account.openingBalanceVerified
      ? "VERIFIED"
      : "UNVERIFIED",
  };
}

// ==================================================
// GET MONTHLY CASHBOOK
// ==================================================

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);

    const accountId = searchParams.get("accountId")?.trim();
    const month = searchParams.get("month");

    // ==================================================
    // 1. VALIDATION
    // ==================================================

    if (!accountId) {
      return NextResponse.json(
        {
          success: false,
          message: "Account ID is required.",
        },
        { status: 400 }
      );
    }

    if (!isValidMonth(month)) {
      return NextResponse.json(
        {
          success: false,
          message: "Provide a valid month in YYYY-MM format.",
        },
        { status: 400 }
      );
    }

    const [year, monthNumber] = month.split("-").map(Number);

    // ==================================================
    // 2. MONTH DATE RANGE
    // ==================================================

    const monthStart = new Date(
      Date.UTC(year, monthNumber - 1, 1)
    );

    const nextMonthStart = new Date(
      Date.UTC(year, monthNumber, 1)
    );

    const monthEnd = new Date(
      nextMonthStart.getTime() - DAY_MS
    );

    const calendarDates = generateCalendarDates(
      monthStart,
      nextMonthStart
    );

    // ==================================================
    // 3. FETCH ACCOUNT
    // ==================================================

    const account = await prisma.account.findUnique({
      where: { id: accountId },
    });

    if (!account) {
      return NextResponse.json(
        {
          success: false,
          message: "Account not found.",
        },
        { status: 404 }
      );
    }

    const accountOpeningDate = formatDate(account.openingDate);
    const accountData = accountResponse(account);

    // ==================================================
    // 4. MONTH BEFORE ACCOUNT OPENING
    // ==================================================

    if (account.openingDate >= nextMonthStart) {
      const dailySummary = calendarDates.map((date) =>
        emptyDailySummary(date)
      );

      return NextResponse.json({
        success: true,
        message: "Account was not opened during this month.",
        month,

        period: {
          startDate: formatDate(monthStart),
          endDate: formatDate(monthEnd),
          accountOpeningDate,
          accountOperationalStartDate: null,
          totalCalendarDays: calendarDates.length,
          accountOpenDays: 0,
          daysWithTransactions: 0,
          noTransactionDays: 0,
        },

        account: accountData,
        summary: null,
        dailySummary,
        entries: [],
      });
    }

    // ==================================================
    // 5. ACCOUNT OPENING INFORMATION
    // ==================================================

    const accountOpenedDuringMonth =
      account.openingDate > monthStart;

    const effectiveStart = accountOpenedDuringMonth
      ? account.openingDate
      : monthStart;

    // ==================================================
    // 6. FETCH ALL REQUIRED RECORDS
    // ==================================================

    const [
      previousTransactions,
      previousTransfers,
      monthlyTransactions,
      monthlyTransfers,
    ] = await Promise.all([
      // Previous transactions
      account.openingDate < monthStart
        ? prisma.transaction.findMany({
            where: {
              accountId,
              transactionDate: {
                gte: account.openingDate,
                lt: monthStart,
              },
            },
            select: {
              type: true,
              amount: true,
            },
          })
        : Promise.resolve([]),

      // Previous transfers
      account.openingDate < monthStart
        ? prisma.transfer.findMany({
            where: {
              transferDate: {
                gte: account.openingDate,
                lt: monthStart,
              },
              OR: [
                { fromAccountId: accountId },
                { toAccountId: accountId },
              ],
            },
            select: {
              fromAccountId: true,
              toAccountId: true,
              amount: true,
            },
          })
        : Promise.resolve([]),

      // Current month transactions
      prisma.transaction.findMany({
        where: {
          accountId,
          transactionDate: {
            gte: effectiveStart,
            lt: nextMonthStart,
          },
        },
        include: {
          particular: {
            select: {
              name: true,
            },
          },
        },
        orderBy: [
          { transactionDate: "asc" },
          { createdAt: "asc" },
        ],
      }),

      // Current month transfers
      prisma.transfer.findMany({
        where: {
          transferDate: {
            gte: effectiveStart,
            lt: nextMonthStart,
          },
          OR: [
            { fromAccountId: accountId },
            { toAccountId: accountId },
          ],
        },
        include: {
          fromAccount: {
            select: {
              id: true,
              name: true,
            },
          },
          toAccount: {
            select: {
              id: true,
              name: true,
            },
          },
        },
        orderBy: [
          { transferDate: "asc" },
          { createdAt: "asc" },
        ],
      }),
    ]);

    // ==================================================
    // 7. CALCULATE MONTH OPENING BALANCE
    // ==================================================

    let openingBalancePaisa = accountOpenedDuringMonth
      ? 0n
      : toPaisa(account.openingBalance);

    // Previous received and payments
    for (const transaction of previousTransactions) {
      const amount = toPaisa(transaction.amount);

      if (transaction.type === "RECEIVED") {
        openingBalancePaisa += amount;
      } else if (transaction.type === "PAYMENT") {
        openingBalancePaisa -= amount;
      } else {
        throw new Error(
          `Invalid transaction type: ${transaction.type}`
        );
      }
    }

    // Previous transfers
    for (const transfer of previousTransfers) {
      const amount = toPaisa(transfer.amount);

      if (transfer.fromAccountId === accountId) {
        openingBalancePaisa -= amount;
      }

      if (transfer.toAccountId === accountId) {
        openingBalancePaisa += amount;
      }
    }

    // ==================================================
    // 8. PREPARE LEDGER ENTRIES
    // ==================================================

    const rows = [];

    // Account opening balance
    if (accountOpenedDuringMonth) {
      const initialBalance = toPaisa(account.openingBalance);

      rows.push({
        id: `opening-${account.id}`,
        date: accountOpeningDate,
        type: "OPENING_BALANCE",
        description: "Account opening balance",
        narration: null,
        reference: null,
        amount: formatMoney(initialBalance),

        accountOpeningPaisa: initialBalance,

        receivedPaisa: 0n,
        paymentPaisa: 0n,
        transferInPaisa: 0n,
        transferOutPaisa: 0n,

        movementPaisa: initialBalance,

        createdAt: account.createdAt,
        sortOrder: 0,
      });
    }

    // Received and payment
    for (const transaction of monthlyTransactions) {
      const amount = toPaisa(transaction.amount);

      if (!["RECEIVED", "PAYMENT"].includes(transaction.type)) {
        throw new Error(
          `Invalid transaction type: ${transaction.type}`
        );
      }

      const isReceived = transaction.type === "RECEIVED";

      rows.push({
        id: transaction.id,
        date: formatDate(transaction.transactionDate),
        type: transaction.type,
        description: transaction.particular.name,
        narration: transaction.narration,
        reference: transaction.reference,
        amount: formatMoney(amount),

        accountOpeningPaisa: 0n,

        receivedPaisa: isReceived ? amount : 0n,
        paymentPaisa: isReceived ? 0n : amount,

        transferInPaisa: 0n,
        transferOutPaisa: 0n,

        movementPaisa: isReceived ? amount : -amount,

        createdAt: transaction.createdAt,
        sortOrder: 1,
      });
    }

    // Transfers
    for (const transfer of monthlyTransfers) {
      const amount = toPaisa(transfer.amount);

      const isTransferOut =
        transfer.fromAccountId === accountId;

      if (
        isTransferOut ===
        (transfer.toAccountId === accountId)
      ) {
        throw new Error(
          `Invalid transfer account relationship: ${transfer.id}`
        );
      }

      rows.push({
        id: `${transfer.id}-${isTransferOut ? "OUT" : "IN"}`,
        date: formatDate(transfer.transferDate),

        type: isTransferOut
          ? "TRANSFER_OUT"
          : "TRANSFER_IN",

        description: isTransferOut
          ? `Transfer to ${transfer.toAccount.name}`
          : `Transfer from ${transfer.fromAccount.name}`,

        narration: transfer.narration,
        reference: transfer.reference,
        amount: formatMoney(amount),

        accountOpeningPaisa: 0n,

        receivedPaisa: 0n,
        paymentPaisa: 0n,

        transferInPaisa: isTransferOut ? 0n : amount,
        transferOutPaisa: isTransferOut ? amount : 0n,

        movementPaisa: isTransferOut ? -amount : amount,

        createdAt: transfer.createdAt,
        sortOrder: 1,
      });
    }

    // ==================================================
    // 9. SORT LEDGER ENTRIES
    // ==================================================

    rows.sort((a, b) => {
      if (a.date !== b.date) {
        return a.date.localeCompare(b.date);
      }

      if (a.sortOrder !== b.sortOrder) {
        return a.sortOrder - b.sortOrder;
      }

      const timeDifference =
        a.createdAt.getTime() - b.createdAt.getTime();

      if (timeDifference !== 0) {
        return timeDifference;
      }

      return a.id.localeCompare(b.id);
    });

    // ==================================================
    // 10. INITIALIZE EVERY CALENDAR DAY
    // ==================================================

    const dailyMap = new Map();

    for (const date of calendarDates) {
      const isAccountOpen = date >= accountOpeningDate;

      dailyMap.set(date, {
        date,
        dayOfWeek: getDayOfWeek(date),

        status: isAccountOpen ? "OPEN" : "NOT_OPENED",
        isAccountOpen,

        openingBalance: null,
        accountOpeningBalance: 0n,

        received: 0n,
        payment: 0n,
        transferIn: 0n,
        transferOut: 0n,

        closingBalance: null,
        netMovement: null,

        entryCount: 0,
        transactionCount: 0,

        hasTransactions: false,
        hasEntries: false,
      });
    }

    // ==================================================
    // 11. GROUP ENTRIES BY DATE
    // ==================================================

    const rowsByDate = new Map();

    for (const row of rows) {
      if (!rowsByDate.has(row.date)) {
        rowsByDate.set(row.date, []);
      }

      rowsByDate.get(row.date).push(row);
    }

    // ==================================================
    // 12. DAILY RUNNING BALANCE ENGINE
    // ==================================================

    let runningBalance = openingBalancePaisa;

    let totalReceived = 0n;
    let totalPayment = 0n;
    let transferIn = 0n;
    let transferOut = 0n;

    let previousDayClosingBalance = null;

    const entries = [];

    for (const date of calendarDates) {
      const daily = dailyMap.get(date);

      // Account not opened yet
      if (!daily.isAccountOpen) {
        continue;
      }

      // Start-of-day balance
      daily.openingBalance = runningBalance;

      // Check previous day carry-forward
      if (
        previousDayClosingBalance !== null &&
        daily.openingBalance !== previousDayClosingBalance
      ) {
        throw new Error(
          `Opening balance carry-forward failed on ${date}.`
        );
      }

      const dayRows = rowsByDate.get(date) || [];

      // Process all entries of this date
      for (const row of dayRows) {
        runningBalance += row.movementPaisa;

        // Monthly totals
        totalReceived += row.receivedPaisa;
        totalPayment += row.paymentPaisa;
        transferIn += row.transferInPaisa;
        transferOut += row.transferOutPaisa;

        // Daily totals
        daily.accountOpeningBalance +=
          row.accountOpeningPaisa;

        daily.received += row.receivedPaisa;
        daily.payment += row.paymentPaisa;
        daily.transferIn += row.transferInPaisa;
        daily.transferOut += row.transferOutPaisa;

        daily.entryCount += 1;
        daily.hasEntries = true;

        if (row.type !== "OPENING_BALANCE") {
          daily.transactionCount += 1;
        }

        // Individual ledger entry
        entries.push({
          id: row.id,
          date: row.date,
          type: row.type,
          description: row.description,
          narration: row.narration,
          reference: row.reference,
          amount: row.amount,

          accountOpeningBalance: formatMoney(
            row.accountOpeningPaisa
          ),

          received: formatMoney(row.receivedPaisa),
          payment: formatMoney(row.paymentPaisa),
          transferIn: formatMoney(row.transferInPaisa),
          transferOut: formatMoney(row.transferOutPaisa),

          balance: formatMoney(runningBalance),
        });
      }

      // End-of-day balance
      daily.closingBalance = runningBalance;

      daily.netMovement =
        daily.closingBalance - daily.openingBalance;

      // Daily accounting validation
      if (
        daily.openingBalance + daily.netMovement !==
        daily.closingBalance
      ) {
        throw new Error(
          `Daily balance calculation failed on ${date}.`
        );
      }

      daily.hasTransactions =
        daily.transactionCount > 0;

      // Save today's closing for tomorrow's opening
      previousDayClosingBalance = daily.closingBalance;
    }

    // ==================================================
    // 13. MONTHLY SUMMARY
    // ==================================================

    const accountOpeningBalanceDuringMonth =
      accountOpenedDuringMonth
        ? toPaisa(account.openingBalance)
        : 0n;

    const netCashFlow =
      totalReceived -
      totalPayment +
      transferIn -
      transferOut;

    const expectedClosingBalance =
      openingBalancePaisa +
      accountOpeningBalanceDuringMonth +
      netCashFlow;

    const closingBalance = runningBalance;

    // Monthly accounting validation
    if (closingBalance !== expectedClosingBalance) {
      throw new Error(
        "Monthly closing balance does not match daily running balance."
      );
    }

    // ==================================================
    // 14. FINAL DAILY CALENDAR SUMMARY
    // ==================================================

    const dailySummary = calendarDates.map((date) => {
      const day = dailyMap.get(date);
      const isOpen = day.isAccountOpen;

      return {
        date: day.date,
        dayOfWeek: day.dayOfWeek,

        status: day.status,
        isAccountOpen: day.isAccountOpen,

        openingBalance: isOpen
          ? formatMoney(day.openingBalance)
          : null,

        accountOpeningBalance: isOpen
          ? formatMoney(day.accountOpeningBalance)
          : null,

        totalReceived: formatMoney(day.received),
        totalPayment: formatMoney(day.payment),

        transferIn: formatMoney(day.transferIn),
        transferOut: formatMoney(day.transferOut),

        netMovement: isOpen
          ? formatMoney(day.netMovement)
          : null,

        closingBalance: isOpen
          ? formatMoney(day.closingBalance)
          : null,

        entryCount: day.entryCount,
        transactionCount: day.transactionCount,

        hasTransactions: day.hasTransactions,
        hasEntries: day.hasEntries,
      };
    });

    // ==================================================
    // 15. CALENDAR STATISTICS
    // ==================================================

    const openDays = dailySummary.filter(
      (day) => day.isAccountOpen
    );

    const daysWithTransactions = openDays.filter(
      (day) => day.hasTransactions
    ).length;

    const noTransactionDays = openDays.filter(
      (day) => !day.hasTransactions
    ).length;

    // ==================================================
    // 16. FINAL RESPONSE
    // ==================================================

    return NextResponse.json(
      {
        success: true,

        message:
          "Calendar-based monthly cashbook generated successfully.",

        month,

        period: {
          startDate: formatDate(monthStart),
          endDate: formatDate(monthEnd),

          accountOpeningDate,
          accountOperationalStartDate: formatDate(effectiveStart),

          totalCalendarDays: calendarDates.length,
          accountOpenDays: openDays.length,
          daysWithTransactions,
          noTransactionDays,
        },

        account: accountData,

        summary: {
          openingBalance: formatMoney(openingBalancePaisa),

          accountOpeningBalanceDuringMonth: formatMoney(
            accountOpeningBalanceDuringMonth
          ),

          totalReceived: formatMoney(totalReceived),
          totalPayment: formatMoney(totalPayment),

          transferIn: formatMoney(transferIn),
          transferOut: formatMoney(transferOut),

          netCashFlow: formatMoney(netCashFlow),

          closingBalance: formatMoney(closingBalance),

          entryCount: entries.length,

          transactionCount:
            monthlyTransactions.length +
            monthlyTransfers.length,
        },

        dailySummary,
        entries,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );

  } catch (error) {
    console.error(
      "Monthly Calendar Cashbook API error:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message:
          "Failed to generate calendar-based monthly cashbook.",
      },
      { status: 500 }
    );
  }
}
