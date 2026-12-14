
import { NextResponse } from "next/server";
import prisma from "../../../lib/prisma";

// GET: Read all accounts
export async function GET() {
  try {
    const accounts = await prisma.account.findMany();

    return NextResponse.json({
      success: true,
      message: "Database connection successful",
      count: accounts.length,
      data: accounts,
    });
  } catch (error) {
    console.error("Accounts API error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Database connection failed",
      },
      { status: 500 }
    );
  }
}

// POST: Create a new account
export async function POST(request) {
  try {
    const body = await request.json();

    const {
      name,
      accountType,
      openingBalance,
      openingDate,
      isActive = true,
    } = body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      !["CASH", "BANK"].includes(accountType) ||
      !/^-?\d+(\.\d{1,2})?$/.test(String(openingBalance)) ||
      typeof openingDate !== "string" ||
      Number.isNaN(
        new Date(`${openingDate}T00:00:00.000Z`).getTime()
      ) ||
      typeof isActive !== "boolean"
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid account information" },
        { status: 400 }
      );
    }

    const account = await prisma.$transaction(async (tx) => {
      const existing = await tx.account.findUnique({
        where: { name: name.trim() },
      });

      // Repair the malformed row previously inserted through Studio
      if (existing) {
        if (existing.id === "") {
          await tx.account.delete({
            where: { id: existing.id },
          });
        } else {
          throw new Error("ACCOUNT_ALREADY_EXISTS");
        }
      }

      return tx.account.create({
        data: {
          name: name.trim(),
          accountType,
          openingBalance: String(openingBalance),
          openingDate: new Date(`${openingDate}T00:00:00.000Z`),
          isActive,
        },
      });
    });

    return NextResponse.json(
      {
        success: true,
        message: "Account created successfully",
        data: account,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error.message === "ACCOUNT_ALREADY_EXISTS") {
      return NextResponse.json(
        { success: false, message: "Account already exists" },
        { status: 409 }
      );
    }

    console.error("Account creation error:", error);

    return NextResponse.json(
      { success: false, message: "Account creation failed" },
      { status: 500 }
    );
  }
}
