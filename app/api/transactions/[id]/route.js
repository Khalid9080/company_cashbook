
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
  const amount = String(value ?? "").trim();

  return (
    /^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(amount) &&
    Number(amount) > 0
  );
}

function validateText(value, field, maxLength) {
  if (
    value != null &&
    (typeof value !== "string" || value.length > maxLength)
  ) {
    throw new ApiError(`Invalid ${field}`);
  }
}

function validateId(value, field) {
  if (typeof value !== "string" || !value.trim()) {
    throw new ApiError(`${field} is required`);
  }
}

// PATCH: Update transaction
export async function PATCH(request, { params }) {
  try {
    const { id } = await params;
    const body = await request.json();

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new ApiError("Invalid transaction information");
    }

    const allowedFields = [
      "transactionDate",
      "amount",
      "accountId",
      "particularId",
      "brandId",
      "partyId",
      "expenseParticularId",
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

    if ("amount" in body && !isValidAmount(body.amount)) {
      throw new ApiError("Invalid transaction amount");
    }

    if ("accountId" in body) {
      validateId(body.accountId, "Paid From Account / Account");
    }

    validateText(body.narration, "narration", 500);
    validateText(body.reference, "reference", 100);

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.transaction.findUnique({
        where: { id },
      });

      if (!existing) {
        throw new ApiError("Transaction not found", 404);
      }

      const accountId = body.accountId ?? existing.accountId;

      if (!accountId) {
        throw new ApiError("Paid From Account is required");
      }

      const account = await tx.account.findUnique({
        where: { id: accountId },
      });

      if (!account) {
        throw new ApiError("Account not found", 404);
      }

      if (
        !account.isActive &&
        accountId !== existing.accountId
      ) {
        throw new ApiError("Selected account is inactive");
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
        ...( "amount" in body
          ? { amount: String(body.amount).trim() }
          : {}),
        ...( "accountId" in body ? { accountId } : {}),
        ...( "narration" in body
          ? { narration: body.narration?.trim() || null }
          : {}),
        ...( "reference" in body
          ? { reference: body.reference?.trim() || null }
          : {}),
      };

      // Legacy transaction compatibility
      const isLegacy =
        !existing.brandId &&
        !existing.partyId &&
        !existing.expenseParticularId;

      if (isLegacy) {
        if (
          "brandId" in body ||
          "partyId" in body ||
          "expenseParticularId" in body
        ) {
          throw new ApiError(
            "Legacy transactions must use their original Particular"
          );
        }

        const particularId =
          body.particularId ?? existing.particularId;

        if (!particularId) {
          throw new ApiError("Particular is required");
        }

        const particular = await tx.particular.findUnique({
          where: { id: particularId },
        });

        if (!particular) {
          throw new ApiError("Particular not found", 404);
        }

        if (
          !particular.isActive &&
          particularId !== existing.particularId
        ) {
          throw new ApiError("Selected particular is inactive");
        }

        if (particular.type !== existing.type) {
          throw new ApiError("Particular type does not match transaction type");
        }

        data.particularId = particularId;
      } else if (existing.type === "RECEIVED") {
        if (
          "particularId" in body ||
          "expenseParticularId" in body
        ) {
          throw new ApiError(
            "Receive transactions require Brand and Party"
          );
        }

        const brandId = body.brandId ?? existing.brandId;
        const partyId = body.partyId ?? existing.partyId;

        validateId(brandId, "Brand");
        validateId(partyId, "Party Name");

        const [brand, party] = await Promise.all([
          tx.brand.findUnique({ where: { id: brandId } }),
          tx.party.findUnique({ where: { id: partyId } }),
        ]);

        if (!brand || !party) {
          throw new ApiError("Brand or Party not found", 404);
        }

        if (!brand.isActive && brandId !== existing.brandId) {
          throw new ApiError("Selected brand is inactive");
        }

        if (!party.isActive && partyId !== existing.partyId) {
          throw new ApiError("Selected party is inactive");
        }

        data.brandId = brandId;
        data.partyId = partyId;
      } else {
        if (
          "particularId" in body ||
          "brandId" in body ||
          "partyId" in body
        ) {
          throw new ApiError(
            "Payment transactions require Expense Particular"
          );
        }

        const expenseParticularId =
          body.expenseParticularId ?? existing.expenseParticularId;

        validateId(expenseParticularId, "Expense Particular");

        const expenseParticular =
          await tx.expenseParticular.findUnique({
            where: { id: expenseParticularId },
            include: { expenseHead: true },
          });

        if (!expenseParticular) {
          throw new ApiError("Expense Particular not found", 404);
        }

        if (
          !expenseParticular.isActive &&
          expenseParticularId !== existing.expenseParticularId
        ) {
          throw new ApiError("Expense Particular is inactive");
        }

        if (
          !expenseParticular.expenseHead.isActive &&
          expenseParticularId !== existing.expenseParticularId
        ) {
          throw new ApiError("Expense Head is inactive");
        }

        data.expenseParticularId = expenseParticularId;
      }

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
