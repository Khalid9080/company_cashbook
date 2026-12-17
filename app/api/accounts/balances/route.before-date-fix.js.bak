
import { NextResponse } from "next/server";
import prisma from "../../../../lib/prisma";

// Validate YYYY-MM-DD without accepting impossible dates.
function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

// Convert Decimal values into integer paisa.
// This avoids JavaScript floating-point calculation errors.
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

// Convert integer paisa back into a precise decimal string.
function formatMoney(paisa) {
  const negative = paisa < 0n;
  const absolute = negative ? -paisa : paisa;

  const whole = absolute / 100n;
  const fraction = (absolute % 100n).toString().padStart(2, "0");

  return `${negative ? "-" : ""}${whole}.${fraction}`;
}

function dateString(value) {
  return value.toISOString().slice(0, 10);
}

// GET: Calculate balances for all accounts.
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);

    const asOf = searchParams.get("asOf");
    const accountId = searchParams.get("accountId");

    // Validate optional historical date.
    if (asOf && !isValidDate(asOf)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid date. Use YYYY-MM-DD format.",
        },
        { status: 400 }
      );
    }

    const asOfDate = asOf
      ? new Date(`${asOf}T00:00:00.000Z`)
      : null;

    // Fetch accounts, including inactive accounts.
    let accounts = await prisma.account.findMany({
      orderBy: [
        { isActive: "desc" },
        { name: "asc" },
      ],
    });

    // Optional single-account lookup.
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

    // Handle empty account database.
    if (accounts.length === 0) {
      return NextResponse.json({
        success: true,
        message: "No accounts found.",
        asOf: asOf || null,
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

    // Find earliest account opening date.
    const earliestOpeningDate = accounts.reduce(
      (earliest, account) =>
        account.openingDate < earliest
          ? account.openingDate
          : earliest,
      accounts[0].openingDate
    );

    // Avoid querying transactions when all accounts
    // were opened after the requested historical date.
    const shouldQuery =
      !asOfDate || earliestOpeningDate <= asOfDate;

    const dateFilter = {
      ...(shouldQuery
        ? { gte: earliestOpeningDate }
        : { gte: asOfDate || earliestOpeningDate }),
      ...(asOfDate ? { lte: asOfDate } : {}),
    };

    let transactions = [];
    let transfers = [];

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

    // Initialize account-wise calculation records.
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

    // Calculate Received and Payment.
    for (const transaction of transactions) {
      const record = calculations.get(transaction.accountId);

      if (!record) continue;

      const { account } = record;

      // Ignore entries before account opening.
      if (transaction.transactionDate < account.openingDate) {
        continue;
      }

      if (asOfDate && transaction.transactionDate > asOfDate) {
        continue;
      }

      const amount = toPaisa(transaction.amount);

      if (transaction.type === "RECEIVED") {
        record.received += amount;
      } else if (transaction.type === "PAYMENT") {
        record.payment += amount;
      }
    }

    // Calculate Transfer In and Transfer Out.
    for (const transfer of transfers) {
      const amount = toPaisa(transfer.amount);

      const source = calculations.get(transfer.fromAccountId);
      const destination = calculations.get(transfer.toAccountId);

      if (
        source &&
        transfer.transferDate >= source.account.openingDate
      ) {
        source.transferOut += amount;
      }

      if (
        destination &&
        transfer.transferDate >= destination.account.openingDate
      ) {
        destination.transferIn += amount;
      }
    }

    // Calculate final account balances.
    const data = [];

    for (const record of calculations.values()) {
      const { account, received, payment, transferIn, transferOut } =
        record;

      const isOpenAsOfDate =
        !asOfDate || account.openingDate <= asOfDate;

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
        openingBalanceVerified: account.openingBalanceVerified,

        isOpenAsOfDate,

        totalReceived: formatMoney(received),
        totalPayment: formatMoney(payment),

        transferIn: formatMoney(transferIn),
        transferOut: formatMoney(transferOut),

        currentBalance: formatMoney(currentBalance),

        verificationStatus: account.openingBalanceVerified
          ? "VERIFIED"
          : "UNVERIFIED",
      });
    }

    // Calculate active account summaries.
    const activeAccounts = data.filter(
      (account) => account.isActive
    );

    const totalActiveCashBalance = activeAccounts
      .filter((account) => account.accountType === "CASH")
      .reduce(
        (sum, account) => sum + toPaisa(account.currentBalance),
        0n
      );

    const totalActiveBankBalance = activeAccounts
      .filter((account) => account.accountType === "BANK")
      .reduce(
        (sum, account) => sum + toPaisa(account.currentBalance),
        0n
      );

    const totalActiveBalance =
      totalActiveCashBalance + totalActiveBankBalance;

    const unverifiedActiveAccounts = activeAccounts.filter(
      (account) => !account.openingBalanceVerified
    ).length;

    return NextResponse.json({
      success: true,
      message: "Account balances calculated successfully.",

      asOf: asOf || null,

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
    console.error("Account Balance API error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to calculate account balances.",
      },
      { status: 500 }
    );
  }
}
