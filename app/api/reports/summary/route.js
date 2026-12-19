
import { NextResponse } from "next/server";


import {
  parseReportFilters,
  buildCashbookReport,
  iterateCashbookLedger,
  ReportValidationError,
} from "../../../../lib/reports/cashbook-report";

// export const runtime = "nodejs";
// export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);

    const filters = parseReportFilters(searchParams);

    const report = await buildCashbookReport(filters);

    // Show a limited ledger preview on the page.
    // Full ledger remains available in PDF and Excel exports.
    const ledgerPreview = [];
    const PREVIEW_LIMIT = 300;

    for await (const entry of iterateCashbookLedger(
      filters,
      report,
      500
    )) {
      ledgerPreview.push(entry);

      if (ledgerPreview.length >= PREVIEW_LIMIT) {
        break;
      }
    }

    return NextResponse.json({
      success: true,

      period: report.period,
      summary: report.summary,
      accounts: report.accounts,

      ledgerPreview,

      previewLimit: PREVIEW_LIMIT,

      hasMore:
        report.summary.ledgerRowCount >
        ledgerPreview.length,
    });

  } catch (error) {
    console.error("Reports Summary API Error:", error);

    if (error instanceof ReportValidationError) {
      return NextResponse.json(
        {
          success: false,
          message: error.message,
        },
        {
          status: error.status,
        }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: "Unable to generate financial report.",
      },
      {
        status: 500,
      }
    );
  }
}
