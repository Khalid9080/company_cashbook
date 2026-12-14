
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

// PATCH: Update transfer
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
      throw new ApiError("Invalid transfer information");
    }

    const allowedFields = [
      "transferDate",
      "amount",
      "fromAccountId",
      "toAccountId",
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
      "transferDate" in body &&
      !isValidDate(body.transferDate)
    ) {
      throw new ApiError("Invalid transfer date");
    }

    if (
      "amount" in body &&
      !isValidAmount(body.amount)
    ) {
      throw new ApiError("Invalid transfer amount");
    }

    for (const field of ["fromAccountId", "toAccountId"]) {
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
      throw new ApiError("Narration must not exceed 500 characters");
    }

    if (
      "reference" in body &&
      body.reference != null &&
      (typeof body.reference !== "string" ||
        body.reference.length > 100)
    ) {
      throw new ApiError("Reference must not exceed 100 characters");
    }

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.transfer.findUnique({
        where: { id },
      });

      if (!existing) {
        throw new ApiError("Transfer not found", 404);
      }

      const fromAccountId =
        body.fromAccountId ?? existing.fromAccountId;

      const toAccountId =
        body.toAccountId ?? existing.toAccountId;

      if (fromAccountId === toAccountId) {
        throw new ApiError(
          "Source and destination accounts cannot be the same"
        );
      }

      const [fromAccount, toAccount] = await Promise.all([
        tx.account.findUnique({
          where: { id: fromAccountId },
        }),
        tx.account.findUnique({
          where: { id: toAccountId },
        }),
      ]);

      if (!fromAccount || !toAccount) {
        throw new ApiError("Account not found", 404);
      }

      if (
        !fromAccount.isActive &&
        fromAccount.id !== existing.fromAccountId
      ) {
        throw new ApiError("Source account is inactive");
      }

      if (
        !toAccount.isActive &&
        toAccount.id !== existing.toAccountId
      ) {
        throw new ApiError("Destination account is inactive");
      }

      const transferDate =
        "transferDate" in body
          ? new Date(`${body.transferDate}T00:00:00.000Z`)
          : existing.transferDate;

      if (
        transferDate < fromAccount.openingDate ||
        transferDate < toAccount.openingDate
      ) {
        throw new ApiError(
          "Transfer date cannot be before either account opening date"
        );
      }

      const data = {
        ...("transferDate" in body ? { transferDate } : {}),
        ...("amount" in body
          ? { amount: String(body.amount).trim() }
          : {}),
        ...("fromAccountId" in body ? { fromAccountId } : {}),
        ...("toAccountId" in body ? { toAccountId } : {}),
        ...("narration" in body
          ? { narration: body.narration?.trim() || null }
          : {}),
        ...("reference" in body
          ? { reference: body.reference?.trim() || null }
          : {}),
      };

      return tx.transfer.update({
        where: { id },
        data,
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

    return NextResponse.json({
      success: true,
      message: "Transfer updated successfully",
      data: updated,
    });

  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: error.status }
      );
    }

    console.error("Transfer PATCH error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to update transfer" },
      { status: 500 }
    );
  }
}

// DELETE: Delete transfer
export async function DELETE(request, { params }) {
  try {
    const { id } = await params;

    await prisma.$transaction(async (tx) => {
      const existing = await tx.transfer.findUnique({
        where: { id },
        select: { id: true },
      });

      if (!existing) {
        throw new ApiError("Transfer not found", 404);
      }

      await tx.transfer.delete({
        where: { id },
      });
    });

    return NextResponse.json({
      success: true,
      message: "Transfer deleted successfully",
      deletedId: id,
    });

  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: error.status }
      );
    }

    console.error("Transfer DELETE error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to delete transfer" },
      { status: 500 }
    );
  }
}
