
import { NextResponse } from "next/server";
import prisma from "../../../../lib/prisma";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const month = searchParams.get("month");

    if (!month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return NextResponse.json(
        { success: false, message: "Valid month is required (YYYY-MM)." },
        { status: 400 }
      );
    }

    const startDate = new Date(`${month}-01T00:00:00.000Z`);

    const endDate = new Date(
      Date.UTC(
        startDate.getUTCFullYear(),
        startDate.getUTCMonth() + 1,
        1
      )
    );

    const [particulars, receivedTotals] = await Promise.all([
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

      prisma.transaction.groupBy({
        by: ["particularId"],
        where: {
          type: "RECEIVED",
          transactionDate: {
            gte: startDate,
            lt: endDate,
          },
        },
        _sum: {
          amount: true,
        },
        _count: {
          _all: true,
        },
      }),
    ]);

    const totalsMap = new Map(
      receivedTotals.map((item) => [
        item.particularId,
        item,
      ])
    );

    const performance = particulars.map((particular) => {
      const total = totalsMap.get(particular.id);

      return {
        particularId: particular.id,
        name: particular.name,
        totalReceived: total?._sum.amount?.toFixed(2) || "0.00",
        transactionCount: total?._count._all || 0,
      };
    });

    performance.sort((a, b) => {
      const amountA = Number(a.totalReceived);
      const amountB = Number(b.totalReceived);

      return amountB - amountA || a.name.localeCompare(b.name);
    });

    const activeResults = performance.filter(
      (item) => Number(item.totalReceived) > 0
    );

    return NextResponse.json({
      success: true,
      month,
      totalParticulars: performance.length,
      activeParticulars: activeResults.length,
      zeroReceivedCount: performance.length - activeResults.length,
      highestReceived: activeResults[0] || null,
      lowestReceived: activeResults.at(-1) || null,
      performance,
    }, {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    });

  } catch (error) {
    console.error("Particular Performance API Error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to generate particular performance.",
      },
      { status: 500 }
    );
  }
}
