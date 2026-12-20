
import { NextResponse } from "next/server";
import prisma from "../../../lib/prisma";

// GET: Fetch expense particulars
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const expenseHeadId = searchParams.get("expenseHeadId");
    const includeInactive = searchParams.get("includeInactive") === "true";

    const data = await prisma.expenseParticular.findMany({
      where: {
        ...(expenseHeadId ? { expenseHeadId } : {}),
        ...(includeInactive ? {} : { isActive: true }),
      },
      include: {
        expenseHead: {
          select: {
            id: true,
            name: true,
            isActive: true,
          },
        },
      },
      orderBy: [
        { expenseHead: { name: "asc" } },
        { name: "asc" },
      ],
    });

    return NextResponse.json({
      success: true,
      count: data.length,
      data,
    });
  } catch (error) {
    console.error("Expense Particulars GET error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to fetch expense particulars" },
      { status: 500 }
    );
  }
}

// POST: Create expense particular
export async function POST(request) {
  try {
    const body = await request.json();

    const name =
      typeof body.name === "string" ? body.name.trim() : "";

    const expenseHeadId = body.expenseHeadId;

    if (
      !name ||
      name.length > 150 ||
      typeof expenseHeadId !== "string" ||
      !expenseHeadId.trim()
    ) {
      return NextResponse.json(
        { success: false, message: "Valid name and expense head are required" },
        { status: 400 }
      );
    }

    const head = await prisma.expenseHead.findUnique({
      where: { id: expenseHeadId },
    });

    if (!head || !head.isActive) {
      return NextResponse.json(
        { success: false, message: "Selected expense head is unavailable" },
        { status: 400 }
      );
    }

    const data = await prisma.expenseParticular.create({
      data: {
        name,
        expenseHeadId,
        isActive: true,
      },
      include: { expenseHead: true },
    });

    return NextResponse.json(
      {
        success: true,
        message: "Expense particular created successfully",
        data,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error.code === "P2002") {
      return NextResponse.json(
        { success: false, message: "Particular already exists under this head" },
        { status: 409 }
      );
    }

    console.error("Expense Particulars POST error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to create expense particular" },
      { status: 500 }
    );
  }
}

// PATCH: Edit or activate/deactivate expense particular
export async function PATCH(request) {
  try {
    const body = await request.json();
    const { id, name, expenseHeadId, isActive } = body;

    if (typeof id !== "string" || !id.trim()) {
      return NextResponse.json(
        { success: false, message: "Particular ID is required" },
        { status: 400 }
      );
    }

    const data = {};

    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim() || name.trim().length > 150) {
        return NextResponse.json(
          { success: false, message: "Invalid particular name" },
          { status: 400 }
        );
      }
      data.name = name.trim();
    }

    if (expenseHeadId !== undefined) {
      if (typeof expenseHeadId !== "string" || !expenseHeadId.trim()) {
        return NextResponse.json(
          { success: false, message: "Valid expense head is required" },
          { status: 400 }
        );
      }

      const head = await prisma.expenseHead.findUnique({
        where: { id: expenseHeadId },
      });

      if (!head || !head.isActive) {
        return NextResponse.json(
          { success: false, message: "Selected expense head is unavailable" },
          { status: 400 }
        );
      }

      data.expenseHeadId = expenseHeadId;
    }

    if (isActive !== undefined) {
      if (typeof isActive !== "boolean") {
        return NextResponse.json(
          { success: false, message: "Invalid active status" },
          { status: 400 }
        );
      }
      data.isActive = isActive;
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json(
        { success: false, message: "Nothing to update" },
        { status: 400 }
      );
    }

    const updated = await prisma.expenseParticular.update({
      where: { id },
      data,
      include: { expenseHead: true },
    });

    return NextResponse.json({
      success: true,
      message: "Expense particular updated successfully",
      data: updated,
    });
  } catch (error) {
    if (error.code === "P2002") {
      return NextResponse.json(
        { success: false, message: "Particular already exists under this head" },
        { status: 409 }
      );
    }

    if (error.code === "P2025") {
      return NextResponse.json(
        { success: false, message: "Particular not found" },
        { status: 404 }
      );
    }

    console.error("Expense Particulars PATCH error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to update expense particular" },
      { status: 500 }
    );
  }
}
