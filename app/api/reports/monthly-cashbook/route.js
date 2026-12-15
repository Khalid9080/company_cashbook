
import { NextResponse } from "next/server";
import prisma from "../../../../lib/prisma";

// ============================================
// 1. HELPER FUNCTIONS
// ============================================

function isValidMonth(value) {
  return (
    typeof value === "string" &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
  );
}

function toPaisa(value) {
  const raw =
    value && typeof value.toFixed === "function"
      ? value.toFixed(2)
      : String(value ?? "0");

  const match = raw.match(/^(-?)(\d+)(?:\.(\d{1,2}))?$/);

  if (!match) {
    throw new Error(`Invalid monetary value: ${raw}`);
  }

  const whole = BigInt(match[2]);
  const fraction = BigInt(
    (match[3] || "").padEnd(2, "0")
  );

  const result = whole * 100n + fraction;

  return match[1] === "-" ? -result : result;
}

function formatMoney(paisa) {
  const negative = paisa < 0n;
  const absolute = negative ? -paisa : paisa;

  const whole = absolute / 100n;
  const fraction = (absolute % 100n)
    .toString()
    .padStart(2, "0");

  return `${negative ? "-" : ""}${whole}.${fraction}`;
}

function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

// Generate every calendar date in the selected month.
function generateCalendarDates(startDate, nextMonthDate) {
  const dates = [];
  const current = new Date(startDate);

  while (current < nextMonthDate) {
    dates.push(formatDate(current));
    current.setUTCDate(current.getUTCDate() + 1);
  }

  return dates;
}

// ============================================
// 2. GET MONTHLY CASHBOOK
// ============================================

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);

    const accountId = searchParams.get("accountId");
    const month = searchParams.get("month");

    // ----------------------------------------
    // VALIDATION
    // ----------------------------------------

    if (!accountId || !accountId.trim()) {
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

    const [year, monthNumber] = month
      .split("-")
      .map(Number);

    if (year < 1000) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid year.",
        },
        { status: 400 }
      );
    }

    // ----------------------------------------
    // MONTH DATE RANGE
    // ----------------------------------------

    const monthStart = new Date(
      Date.UTC(year, monthNumber - 1, 1)
    );

    const nextMonthStart = new Date(
      Date.UTC(year, monthNumber, 1)
    );

    const monthEnd = new Date(
      nextMonthStart.getTime() - 86400000
    );

    // Generate all dates for calendar.
    const calendarDates = generateCalendarDates(
      monthStart,
      nextMonthStart
    );

    // ----------------------------------------
    // FETCH ACCOUNT
    // ----------------------------------------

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

    if (account.openingDate >= nextMonthStart) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Account was not opened during the selected month.",
        },
        { status: 400 }
      );
    }

    const accountOpeningDate = formatDate(
      account.openingDate
    );

    const accountOpenedDuringMonth =
      account.openingDate > monthStart;

    const effectiveStart = accountOpenedDuringMonth
      ? account.openingDate
      : monthStart;

    // ----------------------------------------
    // FETCH PREVIOUS AND MONTHLY RECORDS
    // ----------------------------------------

    const [
      previousTransactions,
      previousTransfers,
      monthlyTransactions,
      monthlyTransfers,
    ] = await Promise.all([
      // Previous transactions.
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

      // Previous transfers.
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

      // Current month's received and payment entries.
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

      // Current month's transfers.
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

    // ----------------------------------------
    // CALCULATE MONTH OPENING BALANCE
    // ----------------------------------------

    let openingBalancePaisa = accountOpenedDuringMonth
      ? 0n
      : toPaisa(account.openingBalance);

    // Previous received and payments.
    for (const transaction of previousTransactions) {
      const amount = toPaisa(transaction.amount);

      if (transaction.type === "RECEIVED") {
        openingBalancePaisa += amount;
      } else if (transaction.type === "PAYMENT") {
        openingBalancePaisa -= amount;
      }
    }

    // Previous transfers.
    for (const transfer of previousTransfers) {
      const amount = toPaisa(transfer.amount);

      if (transfer.fromAccountId === accountId) {
        openingBalancePaisa -= amount;
      }

      if (transfer.toAccountId === accountId) {
        openingBalancePaisa += amount;
      }
    }

    // ----------------------------------------
    // PREPARE LEDGER ENTRIES
    // ----------------------------------------

    const rows = [];

    // Account opening balance during the month.
    if (accountOpenedDuringMonth) {
      const initialBalance = toPaisa(
        account.openingBalance
      );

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

    // Received and payment entries.
    for (const transaction of monthlyTransactions) {
      const amount = toPaisa(transaction.amount);

      const isReceived =
        transaction.type === "RECEIVED";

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

        movementPaisa: isReceived
          ? amount
          : -amount,

        createdAt: transaction.createdAt,
        sortOrder: 1,
      });
    }

    // Transfer entries.
    for (const transfer of monthlyTransfers) {
      const amount = toPaisa(transfer.amount);

      const isTransferOut =
        transfer.fromAccountId === accountId;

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

        movementPaisa: isTransferOut
          ? -amount
          : amount,

        createdAt: transfer.createdAt,
        sortOrder: 1,
      });
    }

    // ----------------------------------------
    // SORT ENTRIES CHRONOLOGICALLY
    // ----------------------------------------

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

    // ----------------------------------------
    // INITIALIZE ALL CALENDAR DAYS
    // ----------------------------------------

    const dailyMap = new Map();

    for (const date of calendarDates) {
      const isAccountOpen =
        date >= accountOpeningDate;

      dailyMap.set(date, {
        date,

        dayOfWeek: new Date(
          `${date}T00:00:00.000Z`
        ).getUTCDay(),

        status: isAccountOpen
          ? "OPEN"
          : "NOT_OPENED",

        isAccountOpen,

        openingBalance: null,
        accountOpeningBalance: null,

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

    // ----------------------------------------
    // GROUP ENTRIES BY DATE
    // ----------------------------------------

    const rowsByDate = new Map();

    for (const row of rows) {
      if (!rowsByDate.has(row.date)) {
        rowsByDate.set(row.date, []);
      }

      rowsByDate.get(row.date).push(row);
    }

    // ----------------------------------------
    // DAILY RUNNING BALANCE ENGINE
    // ----------------------------------------

    let runningBalance = openingBalancePaisa;

    let totalReceived = 0n;
    let totalPayment = 0n;

    let transferIn = 0n;
    let transferOut = 0n;

    const entries = [];

    // Process every calendar date in order.
    for (const date of calendarDates) {
      const daily = dailyMap.get(date);

      // Account was not open yet.
      // Do not show a misleading zero balance.
      if (!daily.isAccountOpen) {
        continue;
      }

      // Start-of-day balance.
      daily.openingBalance = runningBalance;

      const dayRows = rowsByDate.get(date) || [];

      // Process all transactions of this day.
      for (const row of dayRows) {
        runningBalance += row.movementPaisa;

        // Monthly totals.
        totalReceived += row.receivedPaisa;
        totalPayment += row.paymentPaisa;

        transferIn += row.transferInPaisa;
        transferOut += row.transferOutPaisa;

        // Daily totals.
        daily.accountOpeningBalance =
          (daily.accountOpeningBalance ?? 0n) +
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

        // Store detailed ledger entry.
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

          transferIn: formatMoney(
            row.transferInPaisa
          ),

          transferOut: formatMoney(
            row.transferOutPaisa
          ),

          balance: formatMoney(runningBalance),
        });
      }

      // No opening entry for a normal day.
      if (daily.accountOpeningBalance === null) {
        daily.accountOpeningBalance = 0n;
      }

      // End-of-day balance.
      daily.closingBalance = runningBalance;

      // Net daily movement.
      daily.netMovement =
        runningBalance - daily.openingBalance;

      daily.hasTransactions =
        daily.transactionCount > 0;
    }

    // ----------------------------------------
    // MONTHLY SUMMARY
    // ----------------------------------------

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

    // Accounting consistency check.
    if (closingBalance !== expectedClosingBalance) {
      throw new Error(
        "Monthly closing balance does not match daily running balance."
      );
    }

    // ----------------------------------------
    // FINAL DAILY CALENDAR SUMMARY
    // ----------------------------------------

    const dailySummary = calendarDates.map((date) => {
      const day = dailyMap.get(date);

      const isOpen = day.isAccountOpen;

      return {
        date: day.date,
        dayOfWeek: day.dayOfWeek,

        status: day.status,
        isAccountOpen: day.isAccountOpen,

        // null when account was not opened yet.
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

    // ----------------------------------------
    // CALENDAR STATISTICS
    // ----------------------------------------

    const openDays = dailySummary.filter(
      (day) => day.isAccountOpen
    );

    const daysWithTransactions = openDays.filter(
      (day) => day.hasTransactions
    ).length;

    const noTransactionDays = openDays.filter(
      (day) => !day.hasTransactions
    ).length;

    // ----------------------------------------
    // FINAL RESPONSE
    // ----------------------------------------

    return NextResponse.json({
      success: true,

      message:
        "Calendar-based monthly cashbook generated successfully.",

      month,

      period: {
        startDate: formatDate(monthStart),
        endDate: formatDate(monthEnd),

        accountOpeningDate: accountOpeningDate,

        accountOperationalStartDate:
          formatDate(effectiveStart),

        totalCalendarDays: calendarDates.length,

        accountOpenDays: openDays.length,

        daysWithTransactions,

        noTransactionDays,
      },

      account: {
        id: account.id,
        name: account.name,

        accountType: account.accountType,
        isActive: account.isActive,

        openingDate: accountOpeningDate,

        openingBalance: formatMoney(
          toPaisa(account.openingBalance)
        ),

        openingBalanceVerified:
          account.openingBalanceVerified,

        verificationStatus:
          account.openingBalanceVerified
            ? "VERIFIED"
            : "UNVERIFIED",
      },

      summary: {
        openingBalance: formatMoney(
          openingBalancePaisa
        ),

        accountOpeningBalanceDuringMonth:
          formatMoney(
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
    });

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
