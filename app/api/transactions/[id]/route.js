
import { NextResponse } from "next/server";
import prisma from "../../../../lib/prisma";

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
  const amount = String(value).trim();

  return (
    /^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(amount) &&
    Number(amount) > 0
  );
}

// PATCH: Update transaction
export async function PATCH(request, { params }) {
  try {
    const { id } = await params;

    let body;

    try {
      body = await request.json();
    } catch {
      throw new ApiError("Invalid request body");
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new ApiError("Invalid transaction information");
    }

    const allowedFields = [
      "transactionDate",
      "amount",
      "accountId",
      "particularId",
      "narration",
      "reference",
    ];

    const keys = Object.keys(body);

    if (
      keys.length === 0 ||
      keys.some((key) => !allowedFields.includes(key))
    ) {
      throw new ApiError("Invalid or empty update information");
    }

    if (
      "transactionDate" in body &&
      !isValidDate(body.transactionDate)
    ) {
      throw new ApiError("Invalid transaction date");
    }

    if (
      "amount" in body &&
      !isValidAmount(body.amount)
    ) {
      throw new ApiError("Invalid transaction amount");
    }

    for (const field of ["accountId", "particularId"]) {
      if (
        field in body &&
        (typeof body[field] !== "string" || !body[field].trim())
      ) {
        throw new ApiError(`${field} is required`);
      }
    }

    if (
      "narration" in body &&
      body.narration != null &&
      (typeof body.narration !== "string" ||
        body.narration.length > 500)
    ) {
      throw new ApiError("Invalid narration");
    }

    if (
      "reference" in body &&
      body.reference != null &&
      (typeof body.reference !== "string" ||
        body.reference.length > 100)
    ) {
      throw new ApiError("Invalid reference");
    }

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.transaction.findUnique({
        where: { id },
      });

      if (!existing) {
        throw new ApiError("Transaction not found", 404);
      }

      const accountId = body.accountId ?? existing.accountId;
      const particularId =
        body.particularId ?? existing.particularId;

      const [account, particular] = await Promise.all([
        tx.account.findUnique({ where: { id: accountId } }),
        tx.particular.findUnique({ where: { id: particularId } }),
      ]);

      if (!account) {
        throw new ApiError("Account not found", 404);
      }

      if (
        !account.isActive &&
        account.id !== existing.accountId
      ) {
        throw new ApiError("Selected account is inactive");
      }

      if (!particular) {
        throw new ApiError("Particular not found", 404);
      }

      if (
        !particular.isActive &&
        particular.id !== existing.particularId
      ) {
        throw new ApiError("Selected particular is inactive");
      }

      if (particular.type !== existing.type) {
        throw new ApiError("Particular type does not match transaction type");
      }

      const transactionDate =
        "transactionDate" in body
          ? new Date(`${body.transactionDate}T00:00:00.000Z`)
          : existing.transactionDate;

      if (transactionDate < account.openingDate) {
        throw new ApiError(
          "Transaction date cannot be before account opening date"
        );
      }

      const data = {
        ...( "transactionDate" in body ? { transactionDate } : {}),
        ...( "amount" in body ? { amount: String(body.amount).trim() } : {}),
        ...( "accountId" in body ? { accountId } : {}),
        ...( "particularId" in body ? { particularId } : {}),
        ...( "narration" in body
          ? { narration: body.narration?.trim() || null }
          : {}),
        ...( "reference" in body
          ? { reference: body.reference?.trim() || null }
          : {}),
      };

      return tx.transaction.update({
        where: { id },
        data,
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

    return NextResponse.json({
      success: true,
      message: "Transaction updated successfully",
      data: updated,
    });

  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: error.status }
      );
    }

    console.error("Transaction PATCH error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to update transaction" },
      { status: 500 }
    );
  }
}

// DELETE: Permanently delete transaction
export async function DELETE(request, { params }) {
  try {
    const { id } = await params;

    const existing = await prisma.transaction.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      throw new ApiError("Transaction not found", 404);
    }

    await prisma.transaction.delete({
      where: { id },
    });

    return NextResponse.json({
      success: true,
      message: "Transaction deleted successfully",
      deletedId: id,
    });

  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: error.status }
      );
    }

    console.error("Transaction DELETE error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to delete transaction" },
      { status: 500 }
    );
  }
}
