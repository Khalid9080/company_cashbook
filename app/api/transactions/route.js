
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

// GET: Fetch transactions
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);

    const type = searchParams.get("type");
    const accountId = searchParams.get("accountId");
    const from = searchParams.get("from");
    const to = searchParams.get("to");

    if (type && !["RECEIVED", "PAYMENT"].includes(type)) {
      throw new ApiError("Invalid transaction type");
    }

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
      ...(type ? { type } : {}),
      ...(accountId ? { accountId } : {}),
      ...(from || to
        ? {
            transactionDate: {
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

    const transactions = await prisma.transaction.findMany({
      where,
      include: {
        account: {
          select: {
            id: true,
            name: true,
            accountType: true,
          },
        },
        particular: {
          select: {
            id: true,
            name: true,
            type: true,
          },
        },
      },
      orderBy: [
        { transactionDate: "desc" },
        { createdAt: "desc" },
      ],
      take: 500,
    });

    return NextResponse.json({
      success: true,
      count: transactions.length,
      data: transactions,
    });

  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: error.status }
      );
    }

    console.error("Transaction GET error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to fetch transactions" },
      { status: 500 }
    );
  }
}

// POST: Create Received or Payment entry
export async function POST(request) {
  try {
    let body;

    try {
      body = await request.json();
    } catch {
      throw new ApiError("Invalid request body");
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new ApiError("Invalid transaction information");
    }

    const {
      transactionDate,
      type,
      amount,
      accountId,
      particularId,
      narration,
      reference,
    } = body;

    if (!["RECEIVED", "PAYMENT"].includes(type)) {
      throw new ApiError("Select a valid transaction type");
    }

    if (!isValidDate(transactionDate)) {
      throw new ApiError("Please provide a valid transaction date");
    }

    const amountString = String(amount).trim();

    if (
      !/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(amountString) ||
      Number(amountString) <= 0
    ) {
      throw new ApiError("Amount must be greater than zero with maximum 2 decimal places");
    }

    if (
      typeof accountId !== "string" ||
      !accountId.trim() ||
      typeof particularId !== "string" ||
      !particularId.trim()
    ) {
      throw new ApiError("Account and Particular are required");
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
      `${transactionDate}T00:00:00.000Z`
    );

    const transaction = await prisma.$transaction(async (tx) => {
      const [account, particular] = await Promise.all([
        tx.account.findUnique({
          where: { id: accountId },
        }),
        tx.particular.findUnique({
          where: { id: particularId },
        }),
      ]);

      if (!account) {
        throw new ApiError("Account not found", 404);
      }

      if (!account.isActive) {
        throw new ApiError("This account is inactive");
      }

      if (!particular) {
        throw new ApiError("Particular not found", 404);
      }

      if (!particular.isActive) {
        throw new ApiError("This particular is inactive");
      }

      if (particular.type !== type) {
        throw new ApiError(
          "Selected Particular does not match transaction type"
        );
      }

      if (entryDate < account.openingDate) {
        throw new ApiError(
          "Transaction date cannot be before account opening date"
        );
      }

      return tx.transaction.create({
        data: {
          transactionDate: entryDate,
          type,
          amount: amountString,
          accountId,
          particularId,
          narration: narration?.trim() || null,
          reference: reference?.trim() || null,
        },
        include: {
          account: {
            select: {
              id: true,
              name: true,
              accountType: true,
            },
          },
          particular: {
            select: {
              id: true,
              name: true,
              type: true,
            },
          },
        },
      });
    });

    return NextResponse.json(
      {
        success: true,
        message: "Transaction created successfully",
        data: transaction,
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

    console.error("Transaction POST error:", error);

    return NextResponse.json(
      { success: false, message: "Transaction creation failed" },
      { status: 500 }
    );
  }
}
