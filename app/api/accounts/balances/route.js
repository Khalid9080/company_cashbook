
import { NextResponse } from "next/server";
import prisma from "../../../../lib/prisma";

// ======================================================
// DATE HELPERS
// ======================================================

// Validate YYYY-MM-DD without accepting impossible dates.
function isValidDate(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

// Get current date using Bangladesh timezone.
function getTodayInDhaka() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  );

  return `${values.year}-${values.month}-${values.day}`;
}

// Get the start of the day after the requested date.
// This makes the entire requested date inclusive.
function getNextDayStart(value) {
  const [year, month, day] = value.split("-").map(Number);

  return new Date(Date.UTC(year, month - 1, day + 1));
}

// Format Date into YYYY-MM-DD.
function dateString(value) {
  return value.toISOString().slice(0, 10);
}

// ======================================================
// MONEY HELPERS
// ======================================================

// Convert Decimal values into integer paisa.
// Avoid JavaScript floating-point calculation errors.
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
  const fraction = BigInt((match[3] || "").padEnd(2, "0"));

  const result = whole * 100n + fraction;

  return match[1] === "-" ? -result : result;
}

// Convert integer paisa back into decimal string.
function formatMoney(paisa) {
  const negative = paisa < 0n;
  const absolute = negative ? -paisa : paisa;

  const whole = absolute / 100n;
  const fraction = (absolute % 100n)
    .toString()
    .padStart(2, "0");

  return `${negative ? "-" : ""}${whole}.${fraction}`;
}

// ======================================================
// GET: CALCULATE ACCOUNT BALANCES
// ======================================================

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);

    const requestedAsOf = searchParams.get("asOf");
    const accountId = searchParams.get("accountId");

    // If asOf is not supplied, use today's Bangladesh date.
    const asOf = requestedAsOf || getTodayInDhaka();

    // Validate requested date.
    if (!isValidDate(asOf)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid date. Use YYYY-MM-DD format.",
        },
        { status: 400 }
      );
    }

    const asOfDate = new Date(`${asOf}T00:00:00.000Z`);

    const nextDayStart = getNextDayStart(asOf);

    // ==================================================
    // FETCH ACCOUNTS
    // ==================================================

    let accounts = await prisma.account.findMany({
      orderBy: [
        { isActive: "desc" },
        { name: "asc" },
      ],
    });

    // Optional single account lookup.
    if (accountId) {
      const selectedAccount = accounts.find(
        (account) => account.id === accountId
      );

      if (!selectedAccount) {
        return NextResponse.json(
          {
            success: false,
            message: "Account not found.",
          },
          { status: 404 }
        );
      }

      accounts = [selectedAccount];
    }

    // ==================================================
    // EMPTY ACCOUNT DATABASE
    // ==================================================

    if (accounts.length === 0) {
      return NextResponse.json({
        success: true,
        message: "No accounts found.",
        asOf,
        count: 0,

        summary: {
          activeAccountCount: 0,
          totalActiveCashBalance: "0.00",
          totalActiveBankBalance: "0.00",
          totalActiveBalance: "0.00",
          unverifiedActiveAccounts: 0,
        },

        data: [],
      });
    }

    // ==================================================
    // DETERMINE DATE RANGE
    // ==================================================

    const earliestOpeningDate = accounts.reduce(
      (earliest, account) =>
        account.openingDate < earliest
          ? account.openingDate
          : earliest,
      accounts[0].openingDate
    );

    // Query only when at least one account existed
    // by the requested date.
    const shouldQuery =
      earliestOpeningDate < nextDayStart;

    const dateFilter = {
      gte: earliestOpeningDate,
      lt: nextDayStart,
    };

    let transactions = [];
    let transfers = [];

    // ==================================================
    // FETCH TRANSACTIONS AND TRANSFERS
    // ==================================================

    if (shouldQuery) {
      [transactions, transfers] = await Promise.all([
        prisma.transaction.findMany({
          where: {
            transactionDate: dateFilter,
          },

          select: {
            accountId: true,
            transactionDate: true,
            type: true,
            amount: true,
          },
        }),

        prisma.transfer.findMany({
          where: {
            transferDate: dateFilter,
          },

          select: {
            fromAccountId: true,
            toAccountId: true,
            transferDate: true,
            amount: true,
          },
        }),
      ]);
    }

    // ==================================================
    // INITIALIZE ACCOUNT CALCULATIONS
    // ==================================================

    const calculations = new Map();

    for (const account of accounts) {
      calculations.set(account.id, {
        account,
        received: 0n,
        payment: 0n,
        transferIn: 0n,
        transferOut: 0n,
      });
    }

    // ==================================================
    // CALCULATE RECEIVED AND PAYMENT
    // ==================================================

    for (const transaction of transactions) {
      const record = calculations.get(transaction.accountId);

      if (!record) continue;

      const { account } = record;

      // Ignore transactions before account opening.
      if (transaction.transactionDate < account.openingDate) {
        continue;
      }

      // Ignore future transactions.
      if (transaction.transactionDate >= nextDayStart) {
        continue;
      }

      const amount = toPaisa(transaction.amount);

      if (transaction.type === "RECEIVED") {
        record.received += amount;
      } else if (transaction.type === "PAYMENT") {
        record.payment += amount;
      }
    }

    // ==================================================
    // CALCULATE TRANSFER IN AND TRANSFER OUT
    // ==================================================

    for (const transfer of transfers) {
      // Ignore future transfers.
      if (transfer.transferDate >= nextDayStart) {
        continue;
      }

      const amount = toPaisa(transfer.amount);

      const source = calculations.get(
        transfer.fromAccountId
      );

      const destination = calculations.get(
        transfer.toAccountId
      );

      // Source account: Transfer Out.
      if (
        source &&
        transfer.transferDate >= source.account.openingDate
      ) {
        source.transferOut += amount;
      }

      // Destination account: Transfer In.
      if (
        destination &&
        transfer.transferDate >= destination.account.openingDate
      ) {
        destination.transferIn += amount;
      }
    }

    // ==================================================
    // CALCULATE FINAL ACCOUNT BALANCES
    // ==================================================

    const data = [];

    for (const record of calculations.values()) {
      const {
        account,
        received,
        payment,
        transferIn,
        transferOut,
      } = record;

      // Account must have been opened by requested date.
      const isOpenAsOfDate =
        account.openingDate < nextDayStart;

      const openingBalance = isOpenAsOfDate
        ? toPaisa(account.openingBalance)
        : 0n;

      const currentBalance =
        openingBalance +
        received -
        payment +
        transferIn -
        transferOut;

      data.push({
        id: account.id,
        name: account.name,
        accountType: account.accountType,
        isActive: account.isActive,

        openingDate: dateString(account.openingDate),

        openingBalance: formatMoney(openingBalance),

        openingBalanceVerified:
          account.openingBalanceVerified,

        isOpenAsOfDate,

        totalReceived: formatMoney(received),
        totalPayment: formatMoney(payment),

        transferIn: formatMoney(transferIn),
        transferOut: formatMoney(transferOut),

        currentBalance: formatMoney(currentBalance),

        verificationStatus:
          account.openingBalanceVerified
            ? "VERIFIED"
            : "UNVERIFIED",
      });
    }

    // ==================================================
    // ACTIVE ACCOUNT SUMMARY
    // ==================================================

    const activeAccounts = data.filter(
      (account) => account.isActive
    );

    const totalActiveCashBalance = activeAccounts
      .filter(
        (account) => account.accountType === "CASH"
      )
      .reduce(
        (sum, account) =>
          sum + toPaisa(account.currentBalance),
        0n
      );

    const totalActiveBankBalance = activeAccounts
      .filter(
        (account) => account.accountType === "BANK"
      )
      .reduce(
        (sum, account) =>
          sum + toPaisa(account.currentBalance),
        0n
      );

    const totalActiveBalance =
      totalActiveCashBalance +
      totalActiveBankBalance;

    const unverifiedActiveAccounts =
      activeAccounts.filter(
        (account) => !account.openingBalanceVerified
      ).length;

    // ==================================================
    // RESPONSE
    // ==================================================

    return NextResponse.json({
      success: true,

      message: "Account balances calculated successfully.",

      asOf,

      count: data.length,

      summary: {
        activeAccountCount: activeAccounts.length,

        totalActiveCashBalance: formatMoney(
          totalActiveCashBalance
        ),

        totalActiveBankBalance: formatMoney(
          totalActiveBankBalance
        ),

        totalActiveBalance: formatMoney(
          totalActiveBalance
        ),

        unverifiedActiveAccounts,
      },

      data,
    });

  } catch (error) {
    console.error(
      "Account Balance API error:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message: "Failed to calculate account balances.",
      },
      { status: 500 }
    );
  }
}
