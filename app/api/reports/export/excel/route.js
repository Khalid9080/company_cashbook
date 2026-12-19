
import ExcelJS from "exceljs";
import { PassThrough, Readable } from "node:stream";

import {
  parseReportFilters,
  buildCashbookReport,
  iterateCashbookLedger,
  ReportValidationError,
} from "../../../../../lib/reports/cashbook-report";

// export const runtime = "nodejs";
// export const dynamic = "force-dynamic";

function numberValue(value) {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

function styleHeader(sheet) {
  sheet.views = [{ state: "frozen", ySplit: 1 }];

  const row = sheet.getRow(1);
  row.height = 25;

  row.eachCell((cell) => {
    cell.font = {
      bold: true,
      color: { argb: "FFFFFFFF" },
      size: 10,
    };

    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF172554" },
    };

    cell.alignment = {
      vertical: "middle",
      horizontal: "left",
    };
  });

  row.commit();
}

function addMoneyFormat(sheet, keys) {
  for (const key of keys) {
    const column = sheet.getColumn(key);
    column.numFmt = '#,##0.00;[Red]-#,##0.00';
  }
}

async function generateWorkbook(output, filters, report) {
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
    stream: output,
    useStyles: true,
    useSharedStrings: true,
  });

  workbook.creator = "XO Cashbook";
  workbook.subject = "Financial Report";
  workbook.title = "XO Cashbook Financial Report";
  workbook.company = "XO Cashbook";
  workbook.created = new Date();

  // =========================================
  // 1. FINANCIAL OVERVIEW
  // =========================================

  const overview = workbook.addWorksheet("Financial Overview");

  overview.columns = [
    { header: "Financial Metric", key: "metric", width: 38 },
    { header: "Value", key: "value", width: 25 },
  ];

  styleHeader(overview);

  const summary = report.summary;

  const overviewRows = [
    ["Report From", filters.from],
    ["Report To", filters.to],
    ["Total Accounts", summary.accountCount],
    ["Active Accounts", summary.activeAccountCount],
    ["Unverified Active Accounts", summary.unverifiedActiveAccounts],
    ["Opening Balance", numberValue(summary.openingBalance)],
    ["Account Opening During Period", numberValue(summary.accountOpeningBalanceDuringPeriod)],
    ["Total Received", numberValue(summary.totalReceived)],
    ["Total Payment", numberValue(summary.totalPayment)],
    ["Transfer In", numberValue(summary.transferIn)],
    ["Transfer Out", numberValue(summary.transferOut)],
    ["Net Cash Flow", numberValue(summary.netCashFlow)],
    ["Closing Balance", numberValue(summary.closingBalance)],
    ["Cash Closing Balance", numberValue(summary.totalCashClosingBalance)],
    ["Bank Closing Balance", numberValue(summary.totalBankClosingBalance)],
    ["Active Accounts Closing Balance", numberValue(summary.totalActiveClosingBalance)],
    ["Transaction Count", summary.transactionCount],
    ["Transfer Count", summary.transferCount],
    ["Ledger Entries", summary.ledgerRowCount],
  ];

  for (const [metric, value] of overviewRows) {
    overview.addRow({ metric, value }).commit();
  }

  addMoneyFormat(overview, ["value"]);
  overview.commit();

  // =========================================
  // 2. ACCOUNT SUMMARY
  // =========================================

  const accountSheet = workbook.addWorksheet("Account Summary");

  accountSheet.columns = [
    { header: "Account Name", key: "name", width: 34 },
    { header: "Account Type", key: "type", width: 15 },
    { header: "Status", key: "status", width: 15 },
    { header: "Opening Balance", key: "opening", width: 20 },
    { header: "New Opening", key: "newOpening", width: 20 },
    { header: "Received", key: "received", width: 20 },
    { header: "Payment", key: "payment", width: 20 },
    { header: "Transfer In", key: "transferIn", width: 20 },
    { header: "Transfer Out", key: "transferOut", width: 20 },
    { header: "Net Cash Flow", key: "net", width: 20 },
    { header: "Closing Balance", key: "closing", width: 22 },
    { header: "Opening Verified", key: "verified", width: 18 },
  ];

  styleHeader(accountSheet);

  for (const account of report.accounts) {
    accountSheet.addRow({
      name: account.name,
      type: account.accountType,
      status: account.isActive ? "Active" : "Inactive",

      opening: numberValue(account.openingBalanceAtPeriodStart),
      newOpening: numberValue(account.accountOpeningBalanceDuringPeriod),

      received: numberValue(account.totalReceived),
      payment: numberValue(account.totalPayment),

      transferIn: numberValue(account.transferIn),
      transferOut: numberValue(account.transferOut),

      net: numberValue(account.netCashFlow),
      closing: numberValue(account.closingBalance),

      verified: account.openingBalanceVerified ? "Yes" : "No",
    }).commit();
  }

  addMoneyFormat(accountSheet, [
    "opening",
    "newOpening",
    "received",
    "payment",
    "transferIn",
    "transferOut",
    "net",
    "closing",
  ]);

  accountSheet.commit();

  // =========================================
  // 3. DETAILED TRANSACTION LEDGER
  // =========================================

  const ledgerSheet = workbook.addWorksheet("Detailed Ledger");

  ledgerSheet.columns = [
    { header: "Date", key: "date", width: 15 },
    { header: "Account", key: "account", width: 30 },
    { header: "Account Type", key: "accountType", width: 15 },
    { header: "Transaction Type", key: "type", width: 20 },
    { header: "Particular / Description", key: "description", width: 38 },
    { header: "Narration", key: "narration", width: 35 },
    { header: "Reference", key: "reference", width: 20 },
    { header: "Amount", key: "amount", width: 18 },
    { header: "Received", key: "received", width: 18 },
    { header: "Payment", key: "payment", width: 18 },
    { header: "Transfer In", key: "transferIn", width: 18 },
    { header: "Transfer Out", key: "transferOut", width: 18 },
    { header: "Running Balance", key: "balance", width: 22 },
  ];

  styleHeader(ledgerSheet);

  let ledgerCount = 0;

  for await (const entry of iterateCashbookLedger(
    filters,
    report,
    500
  )) {
    ledgerSheet.addRow({
      date: entry.date,

      account: entry.accountName,
      accountType: entry.accountType,

      type: entry.type.replaceAll("_", " "),

      description: entry.description || "-",
      narration: entry.narration || "-",
      reference: entry.reference || "-",

      amount: numberValue(entry.amount),
      received: numberValue(entry.received),
      payment: numberValue(entry.payment),

      transferIn: numberValue(entry.transferIn),
      transferOut: numberValue(entry.transferOut),

      balance: numberValue(entry.balance),
    }).commit();

    ledgerCount++;
  }

  addMoneyFormat(ledgerSheet, [
    "amount",
    "received",
    "payment",
    "transferIn",
    "transferOut",
    "balance",
  ]);

  ledgerSheet.commit();

  await workbook.commit();

  return ledgerCount;
}

// =========================================
// GET /api/reports/export/excel
// =========================================

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);

    const filters = parseReportFilters(searchParams);

    const report = await buildCashbookReport(filters);

    const output = new PassThrough();

    void (async () => {
      try {
        await generateWorkbook(output, filters, report);
      } catch (error) {
        console.error("Excel Generation Error:", error);
        output.destroy(error);
      }
    })();

    const filename =
      `XO-Cashbook-${filters.from}-to-${filters.to}.xlsx`;

    return new Response(Readable.toWeb(output), {
      status: 200,

      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",

        "Content-Disposition":
          `attachment; filename="${filename}"`,

        "Cache-Control":
          "no-store, no-cache, must-revalidate",

        "X-Content-Type-Options": "nosniff",
      },
    });

  } catch (error) {
    console.error("Excel Export API Error:", error);

    if (error instanceof ReportValidationError) {
      return Response.json(
        {
          success: false,
          message: error.message,
        },
        {
          status: error.status,
        }
      );
    }

    return Response.json(
      {
        success: false,
        message: "Unable to generate Excel report.",
      },
      {
        status: 500,
      }
    );
  }
}
