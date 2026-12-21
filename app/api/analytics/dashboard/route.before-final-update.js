
import { NextResponse } from "next/server";
import prisma from "../../../../lib/prisma";

import {
  parseReportFilters,
  buildCashbookReport,
  toPaisa,
  formatMoney,
} from "../../../../lib/reports/cashbook-report";

// ======================================================
// DATE HELPERS
// ======================================================

function getToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const get = (type) =>
    parts.find((part) => part.type === type)?.value;

  return `${get("year")}-${get("month")}-${get("day")}`;
}

function dateString(date) {
  return date.toISOString().slice(0, 10);
}

function isValidDate(value) {
  if (
    typeof value !== "string" ||
    !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    dateString(date) === value
  );
}

function isValidMonth(value) {
  return (
    typeof value === "string" &&
    /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value)
  );
}

function getMonthRange(month) {
  const [year, monthNumber] = month.split("-").map(Number);

  const start = new Date(
    Date.UTC(year, monthNumber - 1, 1)
  );

  const next = new Date(
    Date.UTC(year, monthNumber, 1)
  );

  return {
    start,
    next,
    end: new Date(next.getTime() - 86400000),
  };
}

// ======================================================
// FINANCIAL HELPERS
// ======================================================

function createTotals() {
  return {
    received: 0n,
    payment: 0n,
    transferIn: 0n,
    transferOut: 0n,
    transactionCount: 0,
  };
}

function createBreakdown() {
  return {
    CASH: createTotals(),
    BANK: createTotals(),
  };
}

function addTransaction(record, type, amount) {
  if (type === "RECEIVED") {
    record.received += amount;
  } else if (type === "PAYMENT") {
    record.payment += amount;
  }

  record.transactionCount += 1;
}

function serializeTotals(record) {
  return {
    totalReceived: formatMoney(record.received),
    totalPayment: formatMoney(record.payment),

    transferIn: formatMoney(record.transferIn),
    transferOut: formatMoney(record.transferOut),

    netCashFlow: formatMoney(
      record.received -
        record.payment +
        record.transferIn -
        record.transferOut
    ),

    transactionCount: record.transactionCount,
  };
}

function serializeBreakdown(record) {
  return {
    cash: serializeTotals(record.CASH),
    bank: serializeTotals(record.BANK),
  };
}

function addParticular(map, key, id, name, amount, extra = {}) {
  if (!map.has(key)) {
    map.set(key, {
      particularId: id,
      name,
      ...extra,
      amount: 0n,
      transactionCount: 0,
    });
  }

  const record = map.get(key);
  record.amount += amount;
  record.transactionCount += 1;
}

function descending(a, b) {
  if (a.amount > b.amount) return -1;
  if (a.amount < b.amount) return 1;

  return a.name.localeCompare(b.name);
}

function ascending(a, b) {
  if (a.amount < b.amount) return -1;
  if (a.amount > b.amount) return 1;

  return a.name.localeCompare(b.name);
}

function serializeParticular(record) {
  return {
    particularId: record.particularId,
    name: record.name,
    ...(record.headName ? { headName: record.headName } : {}),
    ...(record.brandName ? { brandName: record.brandName } : {}),
    totalAmount: formatMoney(record.amount),
    transactionCount: record.transactionCount,
  };
}

// ======================================================
// DASHBOARD API
// ======================================================

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);

    const today = getToday();

    const selectedDate =
      searchParams.get("date") || today;

    if (!isValidDate(selectedDate)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid date. Use YYYY-MM-DD.",
        },
        { status: 400 }
      );
    }

    const month = searchParams.has("date")
      ? selectedDate.slice(0, 7)
      : searchParams.get("month") || today.slice(0, 7);

    if (!isValidMonth(month)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid month.",
        },
        { status: 400 }
      );
    }

    const monthRange = getMonthRange(month);

    const dayStart = new Date(
      `${selectedDate}T00:00:00.000Z`
    );

    const nextDay = new Date(
      dayStart.getTime() + 86400000
    );

    const balanceFilters = parseReportFilters(
      new URLSearchParams({
        from: selectedDate,
        to: selectedDate,
        includeInactive: "false",
      })
    );

    // ==================================================
    // DATABASE QUERIES
    // ==================================================

    const [
      transactions,
      transfers,
      particulars,
      parties,
      balanceReport,
    ] = await Promise.all([
      prisma.transaction.findMany({
        where: {
          OR: [
            {
              transactionDate: {
                gte: monthRange.start,
                lt: monthRange.next,
              },
            },
            {
              transactionDate: {
                gte: dayStart,
                lt: nextDay,
              },
            },
          ],
        },

        select: {
          id: true,
          type: true,
          amount: true,
          transactionDate: true,
          particularId: true,
          accountId: true,
          narration: true,
          reference: true,
          createdAt: true,

          account: {
            select: {
              id: true,
              name: true,
              accountType: true,
              openingDate: true,
            },
          },

          particular: {
            select: {
              id: true,
              name: true,
            },
          },

          brand: {
            select: {
              id: true,
              name: true,
            },
          },

          party: {
            select: {
              id: true,
              name: true,
            },
          },

          expenseParticular: {
            select: {
              id: true,
              name: true,
              expenseHead: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
        },

        orderBy: [
          { transactionDate: "desc" },
          { createdAt: "desc" },
        ],
      }),

      prisma.transfer.findMany({
        where: {
          OR: [
            {
              transferDate: {
                gte: monthRange.start,
                lt: monthRange.next,
              },
            },
            {
              transferDate: {
                gte: dayStart,
                lt: nextDay,
              },
            },
          ],
        },

        select: {
          id: true,
          amount: true,
          transferDate: true,
          narration: true,
          reference: true,
          createdAt: true,

          fromAccount: {
            select: {
              id: true,
              name: true,
              openingDate: true,
              accountType: true,
            },
          },

          toAccount: {
            select: {
              id: true,
              name: true,
              openingDate: true,
              accountType: true,
            },
          },
        },
      }),

      prisma.particular.findMany({
        where: {
          type: "RECEIVED",
          isActive: true,
        },

        select: {
          id: true,
          name: true,
        },

        orderBy: {
          name: "asc",
        },
      }),

      prisma.party.findMany({
        where: { isActive: true },

        select: {
          id: true,
          name: true,
        },

        orderBy: {
          name: "asc",
        },
      }),

      buildCashbookReport(balanceFilters),
    ]);

    // ==================================================
    // INITIALIZE ANALYTICS
    // ==================================================

    const dayTotals = createTotals();
    const monthTotals = createTotals();

    const dayBreakdown = createBreakdown();
    const monthBreakdown = createBreakdown();

    const dailyMap = new Map();

    const paymentMap = new Map();
    const receivedMap = new Map();
    const dayPaymentMap = new Map();

    const activities = [];
    const dayPayments = [];
    const dayReceived = [];
    const dayTransfers = [];

    let dayTransferAmount = 0n;
    let monthTransferAmount = 0n;

    let dayTransferCount = 0;
    let monthTransferCount = 0;

    const current = new Date(monthRange.start);

    while (current < monthRange.next) {
      dailyMap.set(dateString(current), createTotals());

      current.setUTCDate(current.getUTCDate() + 1);
    }

    // ==================================================
    // RECEIVED AND PAYMENT
    // ==================================================

    for (const transaction of transactions) {
      if (
        transaction.transactionDate <
        transaction.account.openingDate
      ) {
        continue;
      }

      const date = dateString(
        transaction.transactionDate
      );

      const amount = toPaisa(transaction.amount);

      const type = transaction.type;

      const accountType =
        transaction.account.accountType;

      if (dailyMap.has(date)) {
        addTransaction(monthTotals, type, amount);

        addTransaction(
          monthBreakdown[accountType],
          type,
          amount
        );

        addTransaction(
          dailyMap.get(date),
          type,
          amount
        );

        if (type === "PAYMENT") {
          if (transaction.expenseParticular) {
            addParticular(
              paymentMap,
              `expense:${transaction.expenseParticular.id}`,
              transaction.expenseParticular.id,
              transaction.expenseParticular.name,
              amount,
              {
                headName:
                  transaction.expenseParticular.expenseHead?.name || "",
              }
            );
          } else if (transaction.particular) {
            addParticular(
              paymentMap,
              `legacy:${transaction.particular.id}`,
              transaction.particular.id,
              transaction.particular.name,
              amount
            );
          }
        } else if (transaction.party) {
          addParticular(
            receivedMap,
            `party:${transaction.party.id}`,
            transaction.party.id,
            transaction.party.name,
            amount,
            {
              brandName: transaction.brand?.name || "",
            }
          );
        } else if (transaction.particular) {
          addParticular(
            receivedMap,
            `legacy:${transaction.particular.id}`,
            transaction.particular.id,
            transaction.particular.name,
            amount
          );
        }
      }

      if (date !== selectedDate) continue;

      addTransaction(dayTotals, type, amount);

      addTransaction(
        dayBreakdown[accountType],
        type,
        amount
      );

      const counterpartyName =
        type === "RECEIVED"
          ? (
              transaction.party?.name ||
              transaction.particular?.name ||
              "Received"
            )
          : (
              transaction.expenseParticular?.name ||
              transaction.particular?.name ||
              "Payment"
            );

      const entry = {
        id: transaction.id,
        date,
        type,

        particularId:
          transaction.expenseParticular?.id ||
          transaction.party?.id ||
          transaction.particularId ||
          null,

        particularName: counterpartyName,

        brandId: transaction.brand?.id || null,
        brandName: transaction.brand?.name || "",

        partyId: transaction.party?.id || null,
        partyName: transaction.party?.name || "",

        expenseParticularId:
          transaction.expenseParticular?.id || null,

        expenseParticularName:
          transaction.expenseParticular?.name || "",

        expenseHeadName:
          transaction.expenseParticular?.expenseHead?.name || "",

        accountId: transaction.accountId,
        accountName: transaction.account.name,
        accountType,

        from:
          type === "RECEIVED"
            ? counterpartyName
            : transaction.account.name,

        to:
          type === "RECEIVED"
            ? transaction.account.name
            : counterpartyName,

        amount: formatMoney(amount),

        narration: transaction.narration || "",
        reference: transaction.reference || "",

        createdAt: transaction.createdAt.toISOString(),
      };

      activities.push(entry);

      if (type === "PAYMENT") {
        dayPayments.push(entry);

        if (transaction.expenseParticular) {
          addParticular(
            dayPaymentMap,
            `expense:${transaction.expenseParticular.id}`,
            transaction.expenseParticular.id,
            transaction.expenseParticular.name,
            amount,
            {
              headName:
                transaction.expenseParticular.expenseHead?.name || "",
            }
          );
        } else if (transaction.particular) {
          addParticular(
            dayPaymentMap,
            `legacy:${transaction.particular.id}`,
            transaction.particular.id,
            transaction.particular.name,
            amount
          );
        }
      } else {
        dayReceived.push(entry);
      }
    }

    // ==================================================
    // TRANSFER ANALYTICS
    // ==================================================

    for (const transfer of transfers) {
      if (
        transfer.transferDate <
          transfer.fromAccount.openingDate ||
        transfer.transferDate <
          transfer.toAccount.openingDate
      ) {
        continue;
      }

      const date = dateString(transfer.transferDate);

      const amount = toPaisa(transfer.amount);

      const fromType =
        transfer.fromAccount.accountType;

      const toType =
        transfer.toAccount.accountType;

      if (dailyMap.has(date)) {
        monthTransferAmount += amount;
        monthTransferCount += 1;

        monthTotals.transferIn += amount;
        monthTotals.transferOut += amount;

        monthBreakdown[fromType].transferOut += amount;
        monthBreakdown[toType].transferIn += amount;

        dailyMap.get(date).transferIn += amount;
        dailyMap.get(date).transferOut += amount;
      }

      if (date !== selectedDate) continue;

      dayTransferAmount += amount;
      dayTransferCount += 1;

      dayTotals.transferIn += amount;
      dayTotals.transferOut += amount;

      dayBreakdown[fromType].transferOut += amount;
      dayBreakdown[toType].transferIn += amount;

      const entry = {
        id: transfer.id,
        date,

        type: "TRANSFER",

        from: transfer.fromAccount.name,
        to: transfer.toAccount.name,

        fromAccount: transfer.fromAccount.name,
        toAccount: transfer.toAccount.name,

        fromAccountType: fromType,
        toAccountType: toType,

        transferDirection: `${fromType}_TO_${toType}`,

        amount: formatMoney(amount),

        narration: transfer.narration || "",
        reference: transfer.reference || "",

        createdAt: transfer.createdAt.toISOString(),
      };

      activities.push(entry);
      dayTransfers.push(entry);
    }

    activities.sort((a, b) => {
      return (
        b.createdAt.localeCompare(a.createdAt) ||
        a.id.localeCompare(b.id)
      );
    });

    // ==================================================
    // PAYMENT ANALYSIS
    // ==================================================

    const expenses = [...paymentMap.values()]
      .sort(descending)
      .map(serializeParticular);

    const dayExpenses = [...dayPaymentMap.values()]
      .sort(descending)
      .map(serializeParticular);

    // ==================================================
    // PARTICULAR PERFORMANCE
    // ==================================================

    const performance = [
      ...particulars.map((particular) => {
        const record = receivedMap.get(
          `legacy:${particular.id}`
        );

        return {
          particularId: particular.id,
          name: particular.name,
          amount: record?.amount ?? 0n,
          transactionCount:
            record?.transactionCount ?? 0,
        };
      }),

      ...parties.map((party) => {
        const record = receivedMap.get(
          `party:${party.id}`
        );

        return {
          particularId: party.id,
          name: party.name,

          ...(record?.brandName
            ? { brandName: record.brandName }
            : {}),

          amount: record?.amount ?? 0n,
          transactionCount:
            record?.transactionCount ?? 0,
        };
      }),
    ];

    const positive = performance
      .filter((item) => item.amount > 0n)
      .sort(descending);

    const zero = performance
      .filter((item) => item.amount === 0n)
      .sort((a, b) =>
        a.name.localeCompare(b.name)
      );

    const lowest = [...positive]
      .sort(ascending)
      .slice(0, 5);

    // ==================================================
    // RESPONSE OBJECTS
    // ==================================================

    const dayOverview = {
      date: selectedDate,

      ...serializeTotals(dayTotals),

      transferAmount: formatMoney(dayTransferAmount),
      transferCount: dayTransferCount,

      breakdown: serializeBreakdown(dayBreakdown),

      activities,
      payments: dayPayments,
      received: dayReceived,
      transfers: dayTransfers,

      paymentByParticular: dayExpenses,
    };

    const summary = balanceReport.summary;

    return NextResponse.json(
      {
        success: true,

        today,
        selectedDate,
        month,

        generatedAt: new Date().toISOString(),

        period: {
          startDate: dateString(monthRange.start),
          endDate: dateString(monthRange.end),
        },

        currentBalance: {
          asOf: selectedDate,

          totalBalance:
            summary.totalActiveClosingBalance,

          cashBalance:
            summary.totalActiveCashClosingBalance,

          bankBalance:
            summary.totalActiveBankClosingBalance,

          activeAccountCount:
            summary.activeAccountCount,

          unverifiedActiveAccounts:
            summary.unverifiedActiveAccounts,
        },

        dayOverview,

        todayOverview:
          selectedDate === today ? dayOverview : null,

        monthlyOverview: {
          ...serializeTotals(monthTotals),

          transferAmount: formatMoney(
            monthTransferAmount
          ),

          transferCount: monthTransferCount,

          breakdown: serializeBreakdown(
            monthBreakdown
          ),
        },

        dailyActivity: [...dailyMap.entries()].map(
          ([date, totals]) => ({
            date,
            ...serializeTotals(totals),
          })
        ),

        paymentAnalysis: {
          totalExpenseParticulars: expenses.length,
          highestExpense: expenses[0] || null,
          topExpenses: expenses.slice(0, 5),
          expenses,
        },

        receivedPerformance: {
          totalParticulars: performance.length,
          receivedCount: positive.length,
          zeroReceivedCount: zero.length,

          highest: positive[0]
            ? serializeParticular(positive[0])
            : null,

          lowest: lowest[0]
            ? serializeParticular(lowest[0])
            : null,

          topFive: positive
            .slice(0, 5)
            .map(serializeParticular),

          bottomFive: lowest.map(
            serializeParticular
          ),

          zeroReceived: zero.map(
            serializeParticular
          ),

          allReceived: positive.map(
            serializeParticular
          ),
        },
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("Dashboard Analytics API Error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load dashboard analytics.",
      },
      { status: 500 }
    );
  }
}
