
import { NextResponse } from "next/server";

import {
  parseReportFilters,
  buildCashbookReport,
  ReportValidationError,
} from "../../../../lib/reports/cashbook-report";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);

    // 1. Validate report filters
    const filters = parseReportFilters(searchParams);

    // 2. Generate report using shared engine
    const report = await buildCashbookReport(filters);

    // 3. Return summary report
    return NextResponse.json(
      {
        success: true,
        message: "Financial summary generated successfully.",

        generatedAt: new Date().toISOString(),

        period: report.period,

        filters: {
          accountId: filters.accountId || "ALL",
          accountType: filters.accountType || "ALL",
          includeInactive: filters.includeInactive,
        },

        summary: report.summary,

        accounts: report.accounts,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );

  } catch (error) {
    console.error("Summary Report API Error:", error);

    if (error instanceof ReportValidationError) {
      return NextResponse.json(
        {
          success: false,
          message: error.message,
        },
        { status: error.status }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: "Failed to generate financial summary.",
      },
      { status: 500 }
    );
  }
}
