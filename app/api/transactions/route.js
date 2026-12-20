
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

function isValidAmount(value) {
  const amount = String(value ?? "").trim();

  return (
    /^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(amount) &&
    Number(amount) > 0
  );
}

function validateOptionalText(value, field, maxLength) {
  if (
    value != null &&
    (typeof value !== "string" || value.length > maxLength)
  ) {
    throw new ApiError(
      `${field} must not exceed ${maxLength} characters`
    );
  }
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
          include: {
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

// POST: Create new Receive or Payment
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
      brandId,
      partyId,
      expenseParticularId,
      narration,
      reference,
    } = body;

    if (!["RECEIVED", "PAYMENT"].includes(type)) {
      throw new ApiError("Select a valid transaction type");
    }

    if (!isValidDate(transactionDate)) {
      throw new ApiError("Please provide a valid transaction date");
    }

    if (!isValidAmount(amount)) {
      throw new ApiError(
        "Amount must be greater than zero with maximum 2 decimal places"
      );
    }

    if (
      typeof accountId !== "string" ||
      !accountId.trim()
    ) {
      throw new ApiError("Paid From Account / Account is required");
    }

    validateOptionalText(narration, "Narration", 500);
    validateOptionalText(reference, "Reference", 100);

    const entryDate = new Date(
      `${transactionDate}T00:00:00.000Z`
    );

    const transaction = await prisma.$transaction(async (tx) => {
      const account = await tx.account.findUnique({
        where: { id: accountId },
      });

      if (!account) {
        throw new ApiError("Account not found", 404);
      }

      if (!account.isActive) {
        throw new ApiError("Selected account is inactive");
      }

      if (entryDate < account.openingDate) {
        throw new ApiError(
          "Transaction date cannot be before account opening date"
        );
      }

      let data;

      if (type === "RECEIVED") {
        if (
          typeof brandId !== "string" ||
          !brandId.trim() ||
          typeof partyId !== "string" ||
          !partyId.trim()
        ) {
          throw new ApiError("Brand and Party Name are required");
        }

        const [brand, party] = await Promise.all([
          tx.brand.findUnique({ where: { id: brandId } }),
          tx.party.findUnique({ where: { id: partyId } }),
        ]);

        if (!brand || !brand.isActive) {
          throw new ApiError("Selected brand is unavailable");
        }

        if (!party || !party.isActive) {
          throw new ApiError("Selected party is unavailable");
        }

        data = {
          brandId,
          partyId,
        };
      } else {
        if (
          typeof expenseParticularId !== "string" ||
          !expenseParticularId.trim()
        ) {
          throw new ApiError("Expense Particular is required");
        }

        const expenseParticular =
          await tx.expenseParticular.findUnique({
            where: { id: expenseParticularId },
            include: {
              expenseHead: true,
            },
          });

        if (
          !expenseParticular ||
          !expenseParticular.isActive
        ) {
          throw new ApiError(
            "Selected expense particular is unavailable"
          );
        }

        if (!expenseParticular.expenseHead.isActive) {
          throw new ApiError(
            "Selected expense head is inactive"
          );
        }

        data = {
          expenseParticularId,
        };
      }

      return tx.transaction.create({
        data: {
          transactionDate: entryDate,
          type,
          amount: String(amount).trim(),
          accountId,

          particularId: null,

          ...data,

          narration: narration?.trim() || null,
          reference: reference?.trim() || null,
        },
        include: {
          account: true,
          particular: true,
          brand: true,
          party: true,
          expenseParticular: {
            include: {
              expenseHead: true,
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
