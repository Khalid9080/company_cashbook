
import { NextResponse } from "next/server";
import prisma from "../../../lib/prisma";

class ApiError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function isValidDate(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) return false;

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

// GET: Fetch transfers
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);

    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const fromAccountId = searchParams.get("fromAccountId");
    const toAccountId = searchParams.get("toAccountId");

    if (from && !isValidDate(from)) {
      throw new ApiError("Invalid start date");
    }

    if (to && !isValidDate(to)) {
      throw new ApiError("Invalid end date");
    }

    if (from && to && from > to) {
      throw new ApiError("Start date cannot be after end date");
    }

    const where = {
      ...(fromAccountId ? { fromAccountId } : {}),
      ...(toAccountId ? { toAccountId } : {}),
      ...(from || to
        ? {
            transferDate: {
              ...(from
                ? { gte: new Date(`${from}T00:00:00.000Z`) }
                : {}),
              ...(to
                ? { lte: new Date(`${to}T00:00:00.000Z`) }
                : {}),
            },
          }
        : {}),
    };

    const transfers = await prisma.transfer.findMany({
      where,
      include: {
        fromAccount: {
          select: {
            id: true,
            name: true,
            accountType: true,
          },
        },
        toAccount: {
          select: {
            id: true,
            name: true,
            accountType: true,
          },
        },
      },
      orderBy: [
        { transferDate: "desc" },
        { createdAt: "desc" },
      ],
      take: 500,
    });

    return NextResponse.json({
      success: true,
      count: transfers.length,
      data: transfers,
    });

  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: error.status }
      );
    }

    console.error("Transfer GET error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to fetch transfers" },
      { status: 500 }
    );
  }
}

// POST: Create transfer
export async function POST(request) {
  try {
    let body;

    try {
      body = await request.json();
    } catch {
      throw new ApiError("Invalid request body");
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new ApiError("Invalid transfer information");
    }

    const {
      transferDate,
      amount,
      fromAccountId,
      toAccountId,
      narration,
      reference,
    } = body;

    if (!isValidDate(transferDate)) {
      throw new ApiError("Please provide a valid transfer date");
    }

    const amountString = String(amount).trim();

    if (
      !/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(amountString) ||
      Number(amountString) <= 0
    ) {
      throw new ApiError(
        "Amount must be greater than zero with maximum 2 decimal places"
      );
    }

    if (
      typeof fromAccountId !== "string" ||
      !fromAccountId.trim() ||
      typeof toAccountId !== "string" ||
      !toAccountId.trim()
    ) {
      throw new ApiError("Both accounts are required");
    }

    if (fromAccountId === toAccountId) {
      throw new ApiError("Source and destination accounts cannot be the same");
    }

    if (
      narration != null &&
      (typeof narration !== "string" || narration.length > 500)
    ) {
      throw new ApiError("Narration must not exceed 500 characters");
    }

    if (
      reference != null &&
      (typeof reference !== "string" || reference.length > 100)
    ) {
      throw new ApiError("Reference must not exceed 100 characters");
    }

    const entryDate = new Date(
      `${transferDate}T00:00:00.000Z`
    );

    const transfer = await prisma.$transaction(async (tx) => {
      const [fromAccount, toAccount] = await Promise.all([
        tx.account.findUnique({
          where: { id: fromAccountId },
        }),
        tx.account.findUnique({
          where: { id: toAccountId },
        }),
      ]);

      if (!fromAccount || !toAccount) {
        throw new ApiError("One or both accounts were not found", 404);
      }

      if (!fromAccount.isActive || !toAccount.isActive) {
        throw new ApiError("Both accounts must be active");
      }

      if (
        entryDate < fromAccount.openingDate ||
        entryDate < toAccount.openingDate
      ) {
        throw new ApiError(
          "Transfer date cannot be before either account opening date"
        );
      }

      return tx.transfer.create({
        data: {
          transferDate: entryDate,
          amount: amountString,
          fromAccountId,
          toAccountId,
          narration: narration?.trim() || null,
          reference: reference?.trim() || null,
        },
        include: {
          fromAccount: {
            select: {
              id: true,
              name: true,
              accountType: true,
            },
          },
          toAccount: {
            select: {
              id: true,
              name: true,
              accountType: true,
            },
          },
        },
      });
    });

    return NextResponse.json(
      {
        success: true,
        message: "Transfer created successfully",
        data: transfer,
      },
      { status: 201 }
    );

  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: error.status }
      );
    }

    console.error("Transfer POST error:", error);

    return NextResponse.json(
      { success: false, message: "Transfer creation failed" },
      { status: 500 }
    );
  }
}
