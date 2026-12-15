
import PDFDocument from "pdfkit";
import { PassThrough, Readable } from "node:stream";

import {
  parseReportFilters,
  buildCashbookReport,
  iterateCashbookLedger,
  ReportValidationError,
} from "../../../../../lib/reports/cashbook-report";

// ======================================================
// XO CASHBOOK - PDF REPORT EXPORT
// Node.js streaming PDF generation
// ======================================================

const PAGE_MARGIN = 28;
const ROW_HEIGHT = 23;

function money(value) {
  const raw = String(value ?? "0.00");
  const negative = raw.startsWith("-");
  const clean = negative ? raw.slice(1) : raw;

  const [whole, fraction = "00"] = clean.split(".");

  const grouped = whole.replace(
    /\B(?=(\d{3})+(?!\d))/g,
    ","
  );

  return `${negative ? "-" : ""}BDT ${grouped}.${fraction.padEnd(2, "0")}`;
}

function displayDate(value) {
  if (!value) return "";

  const date = new Date(`${value}T00:00:00.000Z`);

  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function drawCell(doc, value, x, y, width, height, align = "left") {
  doc
    .font("Helvetica")
    .fontSize(7)
    .fillColor("#334155")
    .text(String(value ?? "-"), x + 4, y + 5, {
      width: width - 8,
      height: height - 8,
      align,
      ellipsis: true,
      lineBreak: false,
    });
}

function scaleColumns(columns, contentWidth) {
  const total = columns.reduce(
    (sum, column) => sum + column.width,
    0
  );

  const factor = Math.min(1, contentWidth / total);

  return columns.map((column) => ({
    ...column,
    width: column.width * factor,
  }));
}

async function renderPdf(doc, report, filters, includeDetails) {
  const left = PAGE_MARGIN;
  const contentWidth =
    doc.page.width - PAGE_MARGIN * 2;

  const bottom = doc.page.height - 38;

  let y = PAGE_MARGIN;
  let pageNumber = 1;

  // ====================================================
  // PAGE FOOTER
  // ====================================================

  function drawFooter() {
    doc
      .moveTo(left, doc.page.height - 30)
      .lineTo(
        doc.page.width - PAGE_MARGIN,
        doc.page.height - 30
      )
      .strokeColor("#e2e8f0")
      .lineWidth(0.5)
      .stroke();

    doc
      .font("Helvetica")
      .fontSize(7)
      .fillColor("#64748b")
      .text(
        "XO CASHBOOK | Financial Report",
        left,
        doc.page.height - 22
      );

    doc.text(
      `Page ${pageNumber}`,
      doc.page.width - PAGE_MARGIN - 60,
      doc.page.height - 22,
      {
        width: 60,
        align: "right",
      }
    );
  }

  function newPage() {
    drawFooter();
    doc.addPage();
    pageNumber++;
    y = PAGE_MARGIN;
  }

  // ====================================================
  // SECTION TITLE
  // ====================================================

  function sectionTitle(title) {
    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor("#0f172a")
      .text(title, left, y);

    y += 24;
  }

  // ====================================================
  // TABLE HEADER
  // ====================================================

  function tableHeader(columns) {
    const headerHeight = 27;

    doc
      .roundedRect(
        left,
        y,
        contentWidth,
        headerHeight,
        4
      )
      .fill("#172554");

    let x = left;

    for (const column of columns) {
      doc
        .font("Helvetica-Bold")
        .fontSize(7)
        .fillColor("#ffffff")
        .text(
          column.label,
          x + 4,
          y + 9,
          {
            width: column.width - 8,
            align: column.align || "left",
            ellipsis: true,
            lineBreak: false,
          }
        );

      x += column.width;
    }

    y += headerHeight;
  }

  // ====================================================
  // TABLE ROW
  // ====================================================

  function tableRow(columns, values, index) {
    const height = ROW_HEIGHT;

    if (y + height > bottom) {
      return false;
    }

    doc
      .rect(left, y, contentWidth, height)
      .fill(index % 2 === 0 ? "#f8fafc" : "#ffffff");

    let x = left;

    columns.forEach((column, i) => {
      drawCell(
        doc,
        values[i],
        x,
        y,
        column.width,
        height,
        column.align || "left"
      );

      x += column.width;
    });

    doc
      .moveTo(left, y + height)
      .lineTo(left + contentWidth, y + height)
      .strokeColor("#e2e8f0")
      .lineWidth(0.35)
      .stroke();

    y += height;

    return true;
  }

  // ====================================================
  // FIRST PAGE HEADER
  // ====================================================

  doc
    .roundedRect(left, y, contentWidth, 75, 8)
    .fill("#172554");

  doc
    .font("Helvetica-Bold")
    .fontSize(21)
    .fillColor("#ffffff")
    .text("XO CASHBOOK", left + 18, y + 13);

  doc
    .font("Helvetica")
    .fontSize(11)
    .fillColor("#cbd5e1")
    .text("FINANCIAL REPORT", left + 19, y + 43);

  doc
    .font("Helvetica-Bold")
    .fontSize(10)
    .fillColor("#ffffff")
    .text(
      `${displayDate(filters.from)} - ${displayDate(filters.to)}`,
      left + 400,
      y + 26,
      {
        width: contentWidth - 420,
        align: "right",
      }
    );

  y += 91;

  // ====================================================
  // REPORT INFORMATION
  // ====================================================

  doc
    .font("Helvetica")
    .fontSize(8)
    .fillColor("#64748b")
    .text(
      `Accounts: ${report.summary.accountCount} | ` +
      `Transactions: ${report.summary.transactionCount} | ` +
      `Transfers: ${report.summary.transferCount} | ` +
      `Generated: ${new Date().toISOString()}`,
      left,
      y,
      {
        width: contentWidth,
      }
    );

  y += 22;

  // ====================================================
  // SUMMARY CARDS
  // ====================================================

  const metrics = [
    {
      label: "TOTAL RECEIVED",
      value: money(report.summary.totalReceived),
      color: "#059669",
    },
    {
      label: "TOTAL PAYMENT",
      value: money(report.summary.totalPayment),
      color: "#e11d48",
    },
    {
      label: "NET CASH FLOW",
      value: money(report.summary.netCashFlow),
      color: "#2563eb",
    },
    {
      label: "CLOSING BALANCE",
      value: money(report.summary.closingBalance),
      color: "#172554",
    },
  ];

  const cardGap = 10;
  const cardWidth =
    (contentWidth - cardGap * 3) / 4;

  for (let i = 0; i < metrics.length; i++) {
    const card = metrics[i];

    const x =
      left + i * (cardWidth + cardGap);

    doc
      .roundedRect(x, y, cardWidth, 66, 6)
      .fill("#f8fafc")
      .stroke("#e2e8f0");

    doc
      .font("Helvetica-Bold")
      .fontSize(7)
      .fillColor("#64748b")
      .text(card.label, x + 10, y + 12);

    doc
      .font("Helvetica-Bold")
      .fontSize(10)
      .fillColor(card.color)
      .text(card.value, x + 10, y + 33, {
        width: cardWidth - 20,
        ellipsis: true,
        lineBreak: false,
      });
  }

  y += 84;

  // ====================================================
  // ADDITIONAL SUMMARY
  // ====================================================

  sectionTitle("Financial Overview");

  const overview = [
    ["Opening Balance", money(report.summary.openingBalance)],
    [
      "Account Opening During Period",
      money(report.summary.accountOpeningBalanceDuringPeriod),
    ],
    ["Transfer In", money(report.summary.transferIn)],
    ["Transfer Out", money(report.summary.transferOut)],
    [
      "Cash Closing Balance",
      money(report.summary.totalCashClosingBalance),
    ],
    [
      "Bank Closing Balance",
      money(report.summary.totalBankClosingBalance),
    ],
    [
      "Active Accounts Closing Balance",
      money(report.summary.totalActiveClosingBalance),
    ],
    [
      "Inactive / Unverified Accounts",
      `${report.summary.accountCount - report.summary.activeAccountCount} inactive / ${report.summary.unverifiedActiveAccounts} unverified active`,
    ],
  ];

  const overviewColumnWidth = contentWidth / 2;

  for (let i = 0; i < overview.length; i++) {
    if (y + 20 > bottom) {
      newPage();
      sectionTitle("Financial Overview (continued)");
    }

    const column = i % 2;
    const row = Math.floor(i / 2);

    const x = left + column * overviewColumnWidth;
    const rowY = y + row * 20;

    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor("#64748b")
      .text(overview[i][0], x + 5, rowY, {
        width: overviewColumnWidth * 0.62,
        ellipsis: true,
      });

    doc
      .font("Helvetica-Bold")
      .fontSize(8)
      .fillColor("#0f172a")
      .text(overview[i][1], x + overviewColumnWidth * 0.62, rowY, {
        width: overviewColumnWidth * 0.36 - 5,
        align: "right",
        ellipsis: true,
      });
  }

  y += Math.ceil(overview.length / 2) * 20 + 15;

  // ====================================================
  // ACCOUNT SUMMARY TABLE
  // ====================================================

  const accountColumns = scaleColumns(
    [
      { label: "ACCOUNT", width: 130 },
      { label: "TYPE", width: 42 },
      { label: "STATUS", width: 48 },
      { label: "OPENING", width: 72, align: "right" },
      { label: "NEW OPENING", width: 76, align: "right" },
      { label: "RECEIVED", width: 66, align: "right" },
      { label: "PAYMENT", width: 66, align: "right" },
      { label: "TRANSFER IN", width: 66, align: "right" },
      { label: "TRANSFER OUT", width: 66, align: "right" },
      { label: "CLOSING", width: 78, align: "right" },
    ],
    contentWidth
  );

  sectionTitle("Account Summary");
  tableHeader(accountColumns);

  let accountIndex = 0;

  for (const account of report.accounts) {
    const values = [
      account.name,
      account.accountType,
      account.isActive ? "Active" : "Inactive",
      money(account.openingBalanceAtPeriodStart),
      money(account.accountOpeningBalanceDuringPeriod),
      money(account.totalReceived),
      money(account.totalPayment),
      money(account.transferIn),
      money(account.transferOut),
      money(account.closingBalance),
    ];

    if (!tableRow(accountColumns, values, accountIndex)) {
      newPage();
      sectionTitle("Account Summary (continued)");
      tableHeader(accountColumns);
      tableRow(accountColumns, values, accountIndex);
    }

    accountIndex++;
  }

  // ====================================================
  // DETAILED LEDGER
  // ====================================================

  if (includeDetails) {
    newPage();

    const ledgerColumns = scaleColumns(
      [
        { label: "DATE", width: 52 },
        { label: "ACCOUNT", width: 95 },
        { label: "TYPE", width: 65 },
        { label: "PARTICULAR", width: 125 },
        { label: "NARRATION / REF", width: 130 },
        { label: "RECEIVED", width: 65, align: "right" },
        { label: "PAYMENT", width: 65, align: "right" },
        { label: "TRANSFER IN", width: 65, align: "right" },
        { label: "TRANSFER OUT", width: 65, align: "right" },
        { label: "BALANCE", width: 78, align: "right" },
      ],
      contentWidth
    );

    sectionTitle("Detailed Transaction Ledger");
    tableHeader(ledgerColumns);

    let ledgerIndex = 0;

    for await (const entry of iterateCashbookLedger(
      filters,
      report,
      500
    )) {
      const narration = [
        entry.narration,
        entry.reference
          ? `Ref: ${entry.reference}`
          : null,
      ]
        .filter(Boolean)
        .join(" | ");

      const values = [
        displayDate(entry.date),
        entry.accountName,
        entry.type.replaceAll("_", " "),
        entry.description,
        narration || "-",
        money(entry.received),
        money(entry.payment),
        money(entry.transferIn),
        money(entry.transferOut),
        money(entry.balance),
      ];

      if (!tableRow(ledgerColumns, values, ledgerIndex)) {
        newPage();
        sectionTitle("Detailed Ledger (continued)");
        tableHeader(ledgerColumns);

        tableRow(ledgerColumns, values, ledgerIndex);
      }

      ledgerIndex++;
    }

    if (ledgerIndex === 0) {
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor("#64748b")
        .text(
          "No ledger entries found for the selected period.",
          left,
          y + 5
        );

      y += 25;
    }

    // Ledger total information
    if (y + 35 > bottom) {
      newPage();
    }

    doc
      .moveTo(left, y + 8)
      .lineTo(left + contentWidth, y + 8)
      .strokeColor("#cbd5e1")
      .stroke();

    doc
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor("#172554")
      .text(
        `Total Ledger Entries: ${ledgerIndex}`,
        left,
        y + 16
      );

    y += 35;
  }

  // ====================================================
  // FINAL FOOTER
  // ====================================================

  drawFooter();
}

// ======================================================
// GET /api/reports/export/pdf
// ======================================================

// export const runtime = "nodejs";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);

    // 1. Parse filters
    const filters = parseReportFilters(searchParams);

    // 2. Detail option
    const includeDetails =
      searchParams.get("detail") !== "false";

    // 3. Generate shared summary
    const report = await buildCashbookReport(filters);

    // 4. Create streaming PDF
    const output = new PassThrough();

    const doc = new PDFDocument({
      size: "A4",
      layout: "landscape",
      margin: PAGE_MARGIN,
      compress: true,
      bufferPages: false,
    });

    doc.on("error", (error) => {
      output.destroy(error);
    });

    doc.pipe(output);

    // 5. Generate document asynchronously
    void (async () => {
      try {
        await renderPdf(
          doc,
          report,
          filters,
          includeDetails
        );

        doc.end();
      } catch (error) {
        console.error("PDF Generation Error:", error);
        doc.destroy(error);
      }
    })();

    // 6. Return PDF stream
    const filename =
      `XO-Cashbook-${filters.from}-to-${filters.to}.pdf`;

    return new Response(Readable.toWeb(output), {
      status: 200,

      headers: {
        "Content-Type": "application/pdf",

        "Content-Disposition":
          `attachment; filename="${filename}"`,

        "Cache-Control":
          "no-store, no-cache, must-revalidate",

        "X-Content-Type-Options": "nosniff",
      },
    });

  } catch (error) {
    console.error("PDF Export API Error:", error);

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
        message: "Unable to generate PDF report.",
      },
      {
        status: 500,
      }
    );
  }
}
