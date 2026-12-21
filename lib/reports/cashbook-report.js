
import prisma from "../prisma";

// ======================================================
// XO CASHBOOK - CENTRAL REPORT ENGINE
// Shared by Summary, PDF and Excel
// ======================================================

const DAY_MS = 86400000;

export class ReportValidationError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = "ReportValidationError";
    this.status = status;
  }
}

// ======================================================
// DATE HELPERS
// ======================================================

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

export function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

// ======================================================
// MONEY HELPERS
// Integer paisa calculations prevent floating errors.
// ======================================================

export function toPaisa(value) {
  const raw =
    value && typeof value.toFixed === "function"
      ? value.toFixed(2)
      : String(value ?? "0");

  const match = raw.trim().match(
    /^(-?)(\d+)(?:\.(\d{1,2}))?$/
  );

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

export function formatMoney(paisa) {
  const negative = paisa < 0n;
  const absolute = negative ? -paisa : paisa;

  const whole = absolute / 100n;

  const fraction = (absolute % 100n)
    .toString()
    .padStart(2, "0");

  return `${negative ? "-" : ""}${whole}.${fraction}`;
}

// ======================================================
// REPORT FILTER VALIDATION
// ======================================================

export function parseReportFilters(searchParams) {
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  const accountId = searchParams.get("accountId");
  const accountType = searchParams.get("accountType");

  const includeInactive =
    searchParams.get("includeInactive") !== "false";

  if (!isValidDate(from)) {
    throw new ReportValidationError(
      "Valid start date is required (YYYY-MM-DD)."
    );
  }

  if (!isValidDate(to)) {
    throw new ReportValidationError(
      "Valid end date is required (YYYY-MM-DD)."
    );
  }

  if (from > to) {
    throw new ReportValidationError(
      "Start date cannot be after end date."
    );
  }

  if (
    accountType &&
    !["CASH", "BANK", "ALL"].includes(accountType)
  ) {
    throw new ReportValidationError(
      "Invalid account type."
    );
  }

  const fromDate = new Date(
    `${from}T00:00:00.000Z`
  );

  const toDate = new Date(
    `${to}T00:00:00.000Z`
  );

  const toExclusive = new Date(
    toDate.getTime() + DAY_MS
  );

  return {
    from,
    to,
    fromDate,
    toDate,
    toExclusive,

    accountId:
      accountId && accountId !== "all"
        ? accountId
        : null,

    accountType:
      accountType && accountType !== "ALL"
        ? accountType
        : null,

    includeInactive,
  };
}

// ======================================================
// GROUPED DATA HELPERS
// ======================================================

function createMap(rows, keyFunction) {
  const map = new Map();

  for (const row of rows) {
    map.set(
      keyFunction(row),
      toPaisa(row._sum.amount)
    );
  }

  return map;
}

function getAmount(map, key) {
  return map.get(key) ?? 0n;
}

function getCount(rows) {
  return rows.reduce(
    (total, row) => total + row._count._all,
    0
  );
}

// ======================================================
// MAIN SUMMARY REPORT ENGINE
// PostgreSQL aggregation instead of loading
// all historical transactions into application memory.
// ======================================================

export async function buildCashbookReport(filters) {
  const accountWhere = {
    openingDate: {
      lte: filters.toDate,
    },

    ...(filters.accountId
      ? { id: filters.accountId }
      : {}),

    ...(filters.accountType
      ? { accountType: filters.accountType }
      : {}),

    ...(!filters.includeInactive
      ? { isActive: true }
      : {}),
  };

  const accounts = await prisma.account.findMany({
    where: accountWhere,

    orderBy: [
      { accountType: "asc" },
      { name: "asc" },
    ],
  });

  if (filters.accountId && accounts.length === 0) {
    const exists = await prisma.account.findUnique({
      where: {
        id: filters.accountId,
      },
      select: {
        id: true,
      },
    });

    throw new ReportValidationError(
      exists
        ? "Account was not opened by the selected end date."
        : "Account not found.",
      404
    );
  }

  const accountIds = accounts.map(
    (account) => account.id
  );

  // ====================================================
  // EMPTY REPORT
  // ====================================================

  const emptySummary = {
    accountCount: 0,
    activeAccountCount: 0,
    unverifiedActiveAccounts: 0,

    openingBalance: "0.00",
    accountOpeningBalanceDuringPeriod: "0.00",
    accountOpeningCount: 0,

    totalReceived: "0.00",
    totalPayment: "0.00",

    transferIn: "0.00",
    transferOut: "0.00",

    netCashFlow: "0.00",
    closingBalance: "0.00",

    totalCashClosingBalance: "0.00",
    totalBankClosingBalance: "0.00",

    totalActiveCashClosingBalance: "0.00",
    totalActiveBankClosingBalance: "0.00",
    totalActiveClosingBalance: "0.00",

    transactionCount: 0,
    transferCount: 0,
    ledgerRowCount: 0,
  };

  if (accountIds.length === 0) {
    return {
      period: {
        startDate: filters.from,
        endDate: filters.to,
      },

      summary: emptySummary,
      accounts: [],
    };
  }

  // ====================================================
  // DATE FILTERS
  // ====================================================

  const previousDateFilter = {
    lt: filters.fromDate,
  };

  const periodDateFilter = {
    gte: filters.fromDate,
    lt: filters.toExclusive,
  };

  const transferAccountFilter = {
    OR: [
      {
        fromAccountId: {
          in: accountIds,
        },
      },
      {
        toAccountId: {
          in: accountIds,
        },
      },
    ],
  };

  // ====================================================
  // DATABASE AGGREGATIONS
  // ====================================================

  const [
    previousTransactions,
    previousTransfersOut,
    previousTransfersIn,

    periodTransactions,
    periodTransfersOut,
    periodTransfersIn,

    periodTransferCount,
  ] = await Promise.all([
    // Previous received/payment
    prisma.transaction.groupBy({
      by: ["accountId", "type"],

      where: {
        accountId: {
          in: accountIds,
        },

        transactionDate: previousDateFilter,
      },

      _sum: {
        amount: true,
      },
    }),

    // Previous transfer out
    prisma.transfer.groupBy({
      by: ["fromAccountId"],

      where: {
        fromAccountId: {
          in: accountIds,
        },

        transferDate: previousDateFilter,
      },

      _sum: {
        amount: true,
      },
    }),

    // Previous transfer in
    prisma.transfer.groupBy({
      by: ["toAccountId"],

      where: {
        toAccountId: {
          in: accountIds,
        },

        transferDate: previousDateFilter,
      },

      _sum: {
        amount: true,
      },
    }),

    // Period received/payment
    prisma.transaction.groupBy({
      by: ["accountId", "type"],

      where: {
        accountId: {
          in: accountIds,
        },

        transactionDate: periodDateFilter,
      },

      _sum: {
        amount: true,
      },

      _count: {
        _all: true,
      },
    }),

    // Period transfer out
    prisma.transfer.groupBy({
      by: ["fromAccountId"],

      where: {
        fromAccountId: {
          in: accountIds,
        },

        transferDate: periodDateFilter,
      },

      _sum: {
        amount: true,
      },

      _count: {
        _all: true,
      },
    }),

    // Period transfer in
    prisma.transfer.groupBy({
      by: ["toAccountId"],

      where: {
        toAccountId: {
          in: accountIds,
        },

        transferDate: periodDateFilter,
      },

      _sum: {
        amount: true,
      },

      _count: {
        _all: true,
      },
    }),

    // Unique transfer records
    prisma.transfer.count({
      where: {
        transferDate: periodDateFilter,
        ...transferAccountFilter,
      },
    }),
  ]);

  // ====================================================
  // LOOKUP MAPS
  // ====================================================

  const previousTxMap = createMap(
    previousTransactions,
    (row) => `${row.accountId}:${row.type}`
  );

  const previousOutMap = createMap(
    previousTransfersOut,
    (row) => row.fromAccountId
  );

  const previousInMap = createMap(
    previousTransfersIn,
    (row) => row.toAccountId
  );

  const periodTxMap = createMap(
    periodTransactions,
    (row) => `${row.accountId}:${row.type}`
  );

  const periodOutMap = createMap(
    periodTransfersOut,
    (row) => row.fromAccountId
  );

  const periodInMap = createMap(
    periodTransfersIn,
    (row) => row.toAccountId
  );

  // ====================================================
  // ACCOUNT-WISE CALCULATIONS
  // ====================================================

  let totalOpening = 0n;
  let totalAccountOpening = 0n;

  let totalReceived = 0n;
  let totalPayment = 0n;

  let totalTransferIn = 0n;
  let totalTransferOut = 0n;

  let totalClosing = 0n;

  let cashClosing = 0n;
  let bankClosing = 0n;

  let activeCashClosing = 0n;
  let activeBankClosing = 0n;

  let accountOpeningCount = 0;

  const accountSummaries = [];

  for (const account of accounts) {
    const openingDate = formatDate(
      account.openingDate
    );

    const baseOpening = toPaisa(
      account.openingBalance
    );

    const openedBeforePeriod =
      openingDate <= filters.from;

    const openedDuringPeriod =
      openingDate > filters.from &&
      openingDate <= filters.to;

    const previousReceived = getAmount(
      previousTxMap,
      `${account.id}:RECEIVED`
    );

    const previousPayment = getAmount(
      previousTxMap,
      `${account.id}:PAYMENT`
    );

    const previousIn = getAmount(
      previousInMap,
      account.id
    );

    const previousOut = getAmount(
      previousOutMap,
      account.id
    );

    // Balance at the beginning of selected period
    const openingBalance = openedBeforePeriod
      ? baseOpening +
        previousReceived -
        previousPayment +
        previousIn -
        previousOut
      : 0n;

    // Account opening during selected period
    const accountOpeningBalanceDuringPeriod =
      openedDuringPeriod ? baseOpening : 0n;

    if (openedDuringPeriod) {
      accountOpeningCount++;
    }

    const received = getAmount(
      periodTxMap,
      `${account.id}:RECEIVED`
    );

    const payment = getAmount(
      periodTxMap,
      `${account.id}:PAYMENT`
    );

    const transferIn = getAmount(
      periodInMap,
      account.id
    );

    const transferOut = getAmount(
      periodOutMap,
      account.id
    );

    const netCashFlow =
      received -
      payment +
      transferIn -
      transferOut;

    const closingBalance =
      openingBalance +
      accountOpeningBalanceDuringPeriod +
      netCashFlow;

    // Overall totals
    totalOpening += openingBalance;

    totalAccountOpening +=
      accountOpeningBalanceDuringPeriod;

    totalReceived += received;
    totalPayment += payment;

    totalTransferIn += transferIn;
    totalTransferOut += transferOut;

    totalClosing += closingBalance;

    // Account type totals
    if (account.accountType === "CASH") {
      cashClosing += closingBalance;

      if (account.isActive) {
        activeCashClosing += closingBalance;
      }
    } else {
      bankClosing += closingBalance;

      if (account.isActive) {
        activeBankClosing += closingBalance;
      }
    }

    accountSummaries.push({
      id: account.id,
      name: account.name,
      accountType: account.accountType,

      isActive: account.isActive,

      openingDate,

      openingBalance: formatMoney(baseOpening),

      openingBalanceAtPeriodStart:
        formatMoney(openingBalance),

      accountOpeningBalanceDuringPeriod:
        formatMoney(accountOpeningBalanceDuringPeriod),

      totalReceived: formatMoney(received),
      totalPayment: formatMoney(payment),

      transferIn: formatMoney(transferIn),
      transferOut: formatMoney(transferOut),

      netCashFlow: formatMoney(netCashFlow),

      closingBalance: formatMoney(closingBalance),

      openingBalanceVerified:
        account.openingBalanceVerified,

      verificationStatus:
        account.openingBalanceVerified
          ? "VERIFIED"
          : "UNVERIFIED",
    });
  }

  // ====================================================
  // FINAL SUMMARY
  // ====================================================

  const transactionCount = getCount(
    periodTransactions
  );

  // A transfer can create two ledger rows:
  // one OUT and one IN.
  const transferLedgerRowCount =
    getCount(periodTransfersOut) +
    getCount(periodTransfersIn);

  const netCashFlow =
    totalReceived -
    totalPayment +
    totalTransferIn -
    totalTransferOut;

  const totalActiveClosing =
    activeCashClosing + activeBankClosing;

  const summary = {
    accountCount: accounts.length,

    activeAccountCount: accounts.filter(
      (account) => account.isActive
    ).length,

    unverifiedActiveAccounts: accounts.filter(
      (account) =>
        account.isActive &&
        !account.openingBalanceVerified
    ).length,

    openingBalance: formatMoney(totalOpening),

    accountOpeningBalanceDuringPeriod:
      formatMoney(totalAccountOpening),

    accountOpeningCount,

    totalReceived: formatMoney(totalReceived),
    totalPayment: formatMoney(totalPayment),

    transferIn: formatMoney(totalTransferIn),
    transferOut: formatMoney(totalTransferOut),

    netCashFlow: formatMoney(netCashFlow),

    closingBalance: formatMoney(totalClosing),

    totalCashClosingBalance:
      formatMoney(cashClosing),

    totalBankClosingBalance:
      formatMoney(bankClosing),

    totalActiveCashClosingBalance:
      formatMoney(activeCashClosing),

    totalActiveBankClosingBalance:
      formatMoney(activeBankClosing),

    totalActiveClosingBalance:
      formatMoney(totalActiveClosing),

    transactionCount,
    transferCount: periodTransferCount,

    ledgerRowCount:
      transactionCount +
      transferLedgerRowCount +
      accountOpeningCount,
  };

  return {
    period: {
      startDate: filters.from,
      endDate: filters.to,
    },

    summary,
    accounts: accountSummaries,
  };
}

// ======================================================
// KEYSET PAGINATION
// ======================================================

function cursorCondition(cursor, dateField) {
  if (!cursor) return null;

  return {
    OR: [
      {
        [dateField]: {
          gt: cursor.date,
        },
      },

      {
        [dateField]: cursor.date,

        createdAt: {
          gt: cursor.createdAt,
        },
      },

      {
        [dateField]: cursor.date,
        createdAt: cursor.createdAt,

        id: {
          gt: cursor.id,
        },
      },
    ],
  };
}

// ======================================================
// RECORD SORTING
// Opening balance always comes before transactions
// and transfers on the same date.
// ======================================================

function compareRecords(a, b) {
  const dateDifference =
    a.date.getTime() - b.date.getTime();

  if (dateDifference !== 0) {
    return dateDifference;
  }

  if (a.sortOrder !== b.sortOrder) {
    return a.sortOrder - b.sortOrder;
  }

  const createdDifference =
    a.createdAt.getTime() -
    b.createdAt.getTime();

  if (createdDifference !== 0) {
    return createdDifference;
  }

  const idDifference = a.id.localeCompare(b.id);

  if (idDifference !== 0) {
    return idDifference;
  }

  return a.source.localeCompare(b.source);
}

// ======================================================
// STREAMING LEDGER ITERATOR
// Uses keyset pagination and small batches.
// Does not load the entire ledger into memory.
// ======================================================

export async function* iterateCashbookLedger(
  filters,
  report,
  pageSize = 500
) {
  const accounts = report.accounts;

  const accountIds = accounts.map(
    (account) => account.id
  );

  if (accountIds.length === 0) {
    return;
  }

  const accountMap = new Map(
    accounts.map((account) => [
      account.id,
      account,
    ])
  );

  // Initial running balances
  const balances = new Map(
    accounts.map((account) => [
      account.id,
      toPaisa(account.openingBalanceAtPeriodStart),
    ])
  );

  // Accounts already opened before selected period
  const openingApplied = new Set(
    accounts
      .filter(
        (account) =>
          account.openingDate <= filters.from
      )
      .map((account) => account.id)
  );

  let transactionCursor = null;
  let transferCursor = null;

  const batchSize = Math.min(
    2000,
    Math.max(100, Number(pageSize) || 500)
  );

  // ====================================================
  // FETCH AND MERGE BATCHES
  // ====================================================

  while (true) {
    const txCursorFilter = cursorCondition(
      transactionCursor,
      "transactionDate"
    );

    const transferCursorFilter = cursorCondition(
      transferCursor,
      "transferDate"
    );

    const transactionWhere = {
      accountId: {
        in: accountIds,
      },

      transactionDate: {
        gte: filters.fromDate,
        lt: filters.toExclusive,
      },

      ...(txCursorFilter
        ? { AND: [txCursorFilter] }
        : {}),
    };

    const transferWhere = {
      transferDate: {
        gte: filters.fromDate,
        lt: filters.toExclusive,
      },

      AND: [
        {
          OR: [
            {
              fromAccountId: {
                in: accountIds,
              },
            },

            {
              toAccountId: {
                in: accountIds,
              },
            },
          ],
        },

        ...(transferCursorFilter
          ? [transferCursorFilter]
          : []),
      ],
    };

    const [
      transactions,
      transfers,
    ] = await Promise.all([
      // Transaction batch
      prisma.transaction.findMany({
        where: transactionWhere,

        include: {
          account: {
            select: {
              id: true,
              name: true,
            },
          },

                    particular: {
            select: {
              name: true,
            },
          },

          brand: {
            select: {
              name: true,
            },
          },

          party: {
            select: {
              name: true,
            },
          },

          expenseParticular: {
            select: {
              name: true,
              expenseHead: {
                select: {
                  name: true,
                },
              },
            },
          },
        },

        orderBy: [
          { transactionDate: "asc" },
          { createdAt: "asc" },
          { id: "asc" },
        ],

        take: batchSize,
      }),

      // Transfer batch
      prisma.transfer.findMany({
        where: transferWhere,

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
          { id: "asc" },
        ],

        take: batchSize,
      }),
    ]);

    // ==================================================
    // SYNTHETIC ACCOUNT OPENING EVENTS
    // ==================================================

    const openingEvents = accounts
      .filter(
        (account) =>
          !openingApplied.has(account.id) &&
          account.openingDate > filters.from &&
          account.openingDate <= filters.to
      )
      .map((account) => {
        const date = new Date(
          `${account.openingDate}T00:00:00.000Z`
        );

        return {
          source: "OPENING",
          sortOrder: 0,
          date,
          createdAt: date,
          id: `opening-${account.id}`,
          record: account,
        };
      });

    // ==================================================
    // MERGE RECORDS
    // ==================================================

    const combined = [
      ...openingEvents,

      ...transactions.map((record) => ({
        source: "TRANSACTION",
        sortOrder: 1,
        date: record.transactionDate,
        createdAt: record.createdAt,
        id: record.id,
        record,
      })),

      ...transfers.map((record) => ({
        source: "TRANSFER",
        sortOrder: 1,
        date: record.transferDate,
        createdAt: record.createdAt,
        id: record.id,
        record,
      })),
    ];

    if (combined.length === 0) {
      break;
    }

    combined.sort(compareRecords);

    const consumed = combined.slice(
      0,
      batchSize
    );

    // ==================================================
    // PROCESS EACH RECORD
    // ==================================================

    for (const item of consumed) {
      const record = item.record;
      const date = formatDate(item.date);

      // ------------------------------------------------
      // ACCOUNT OPENING
      // ------------------------------------------------

      if (item.source === "OPENING") {
        const accountId = record.id;

        const amount = toPaisa(
          record.accountOpeningBalanceDuringPeriod
        );

        const balance =
          (balances.get(accountId) ?? 0n) + amount;

        balances.set(accountId, balance);

        openingApplied.add(accountId);

        yield {
          id: item.id,
          date,

          type: "OPENING_BALANCE",

          accountId,
          accountName: record.name,
          accountType: record.accountType,

          description: "Account opening balance",

          narration: null,
          reference: null,

          amount: formatMoney(amount),

          openingBalance: formatMoney(amount),

          accountOpeningBalance:
            formatMoney(amount),

          received: "0.00",
          payment: "0.00",

          transferIn: "0.00",
          transferOut: "0.00",

          balance: formatMoney(balance),
        };

        continue;
      }

      // ------------------------------------------------
      // RECEIVED / PAYMENT
      // ------------------------------------------------

      if (item.source === "TRANSACTION") {
        transactionCursor = {
          date: item.date,
          createdAt: item.createdAt,
          id: item.id,
        };

        const accountId = record.accountId;

        const account = accountMap.get(accountId);

        const amount = toPaisa(record.amount);

        const isReceived =
          record.type === "RECEIVED";

        const movement = isReceived
          ? amount
          : -amount;

        const balance =
          (balances.get(accountId) ?? 0n) +
          movement;

        balances.set(accountId, balance);

        yield {
          id: record.id,
          date,

          type: record.type,

          accountId,
          accountName: record.account.name,
          accountType: account?.accountType,

          description:
  record.type === "RECEIVED"
    ? (
        record.party?.name ||
        record.particular?.name ||
        "Received"
      )
    : (
        record.expenseParticular?.name ||
        record.particular?.name ||
        "Payment"
      ),

          narration: record.narration,
          reference: record.reference,

          amount: formatMoney(amount),

          openingBalance: "0.00",
          accountOpeningBalance: "0.00",

          received: formatMoney(
            isReceived ? amount : 0n
          ),

          payment: formatMoney(
            isReceived ? 0n : amount
          ),

          transferIn: "0.00",
          transferOut: "0.00",

          balance: formatMoney(balance),
        };

        continue;
      }

      // ------------------------------------------------
      // TRANSFER
      // One database record creates two ledger sides.
      // ------------------------------------------------

      transferCursor = {
        date: item.date,
        createdAt: item.createdAt,
        id: item.id,
      };

      if (
        record.fromAccountId === record.toAccountId
      ) {
        throw new Error(
          `Invalid self-transfer: ${record.id}`
        );
      }

      const amount = toPaisa(record.amount);

      // ------------------------------------------------
      // TRANSFER OUT
      // ------------------------------------------------

      if (accountMap.has(record.fromAccountId)) {
        const accountId = record.fromAccountId;

        const account = accountMap.get(accountId);

        const balance =
          (balances.get(accountId) ?? 0n) -
          amount;

        balances.set(accountId, balance);

        yield {
          id: `${record.id}-OUT`,
          date,

          type: "TRANSFER_OUT",

          accountId,
          accountName: record.fromAccount.name,
          accountType: account.accountType,

          description:
            `Transfer to ${record.toAccount.name}`,

          narration: record.narration,
          reference: record.reference,

          amount: formatMoney(amount),

          openingBalance: "0.00",
          accountOpeningBalance: "0.00",

          received: "0.00",
          payment: "0.00",

          transferIn: "0.00",
          transferOut: formatMoney(amount),

          balance: formatMoney(balance),
        };
      }

      // ------------------------------------------------
      // TRANSFER IN
      // ------------------------------------------------

      if (accountMap.has(record.toAccountId)) {
        const accountId = record.toAccountId;

        const account = accountMap.get(accountId);

        const balance =
          (balances.get(accountId) ?? 0n) +
          amount;

        balances.set(accountId, balance);

        yield {
          id: `${record.id}-IN`,
          date,

          type: "TRANSFER_IN",

          accountId,
          accountName: record.toAccount.name,
          accountType: account.accountType,

          description:
            `Transfer from ${record.fromAccount.name}`,

          narration: record.narration,
          reference: record.reference,

          amount: formatMoney(amount),

          openingBalance: "0.00",
          accountOpeningBalance: "0.00",

          received: "0.00",
          payment: "0.00",

          transferIn: formatMoney(amount),
          transferOut: "0.00",

          balance: formatMoney(balance),
        };
      }
    }
  }
}
