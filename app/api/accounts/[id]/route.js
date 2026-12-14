
import { NextResponse } from "next/server";
import prisma from "../../../../lib/prisma";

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

// PATCH: Update account
export async function PATCH(request, context) {
  try {
    const { id } = await context.params;
    const body = await request.json();

    const allowedFields = [
      "name",
      "openingBalance",
      "openingDate",
      "openingBalanceVerified",
      "isActive",
    ];

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body) ||
      Object.keys(body).length === 0 ||
      Object.keys(body).some((key) => !allowedFields.includes(key))
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid update information" },
        { status: 400 }
      );
    }

    const existing = await prisma.account.findUnique({
      where: { id },
    });

    if (!existing) {
      return NextResponse.json(
        { success: false, message: "Account not found" },
        { status: 404 }
      );
    }

    const data = {};

    if ("name" in body) {
      if (typeof body.name !== "string" || !body.name.trim()) {
        return NextResponse.json(
          { success: false, message: "Invalid account name" },
          { status: 400 }
        );
      }

      data.name = body.name.trim();
    }

    if ("isActive" in body) {
      if (typeof body.isActive !== "boolean") {
        return NextResponse.json(
          { success: false, message: "Invalid active status" },
          { status: 400 }
        );
      }

      data.isActive = body.isActive;
    }

    const balanceChanged = "openingBalance" in body;
    const dateChanged = "openingDate" in body;
    const openingChanged = balanceChanged || dateChanged;

    if (openingChanged) {
      const [transactionCount, transferCount] = await Promise.all([
        prisma.transaction.count({ where: { accountId: id } }),
        prisma.transfer.count({
          where: {
            OR: [
              { fromAccountId: id },
              { toAccountId: id },
            ],
          },
        }),
      ]);

      if (transactionCount > 0 || transferCount > 0) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Opening balance cannot be changed after financial activity. Use a balance adjustment process.",
          },
          { status: 409 }
        );
      }
    }

    if (balanceChanged) {
      if (
        !/^-?\d{1,12}(\.\d{1,2})?$/.test(
          String(body.openingBalance)
        )
      ) {
        return NextResponse.json(
          { success: false, message: "Invalid opening balance" },
          { status: 400 }
        );
      }

      data.openingBalance = String(body.openingBalance);
      data.openingBalanceVerified = false;
    }

    if (dateChanged) {
      if (!isValidDate(body.openingDate)) {
        return NextResponse.json(
          { success: false, message: "Invalid opening date" },
          { status: 400 }
        );
      }

      data.openingDate = new Date(
        `${body.openingDate}T00:00:00.000Z`
      );

      data.openingBalanceVerified = false;
    }

    if ("openingBalanceVerified" in body) {
      if (
        typeof body.openingBalanceVerified !== "boolean" ||
        (openingChanged && body.openingBalanceVerified === true)
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "Verify the balance separately after updating it",
          },
          { status: 400 }
        );
      }

      data.openingBalanceVerified =
        body.openingBalanceVerified;
    }

    const account = await prisma.account.update({
      where: { id },
      data,
    });

    return NextResponse.json({
      success: true,
      message: "Account updated successfully",
      data: account,
    });

  } catch (error) {
    if (error.code === "P2002") {
      return NextResponse.json(
        { success: false, message: "Account name already exists" },
        { status: 409 }
      );
    }

    console.error("Account update error:", error);

    return NextResponse.json(
      { success: false, message: "Account update failed" },
      { status: 500 }
    );
  }
}
