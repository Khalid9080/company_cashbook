
import { NextResponse } from "next/server";
import prisma from "../../../lib/prisma";

// ======================================================
// GET: Fetch Expense Heads
// Default: Active only
// Management: ?includeInactive=true
// ======================================================

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);

    const includeInactive =
      searchParams.get("includeInactive") === "true";

    const data = await prisma.expenseHead.findMany({
      where: includeInactive
        ? {}
        : { isActive: true },
      include: {
        _count: {
          select: { particulars: true },
        },
      },
      orderBy: { name: "asc" },
    });

    return NextResponse.json({
      success: true,
      count: data.length,
      data,
    });
  } catch (error) {
    console.error("Expense Heads GET error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch expense heads",
      },
      { status: 500 }
    );
  }
}

// ======================================================
// POST: Create Expense Head
// ======================================================

export async function POST(request) {
  try {
    const body = await request.json();

    const name =
      typeof body.name === "string"
        ? body.name.trim()
        : "";

    if (!name || name.length > 100) {
      return NextResponse.json(
        {
          success: false,
          message: "Valid expense head name is required",
        },
        { status: 400 }
      );
    }

    const data = await prisma.expenseHead.create({
      data: {
        name,
        isActive: true,
      },
    });

    return NextResponse.json(
      {
        success: true,
        message: "Expense head created successfully",
        data,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error.code === "P2002") {
      return NextResponse.json(
        {
          success: false,
          message: "Expense head already exists",
        },
        { status: 409 }
      );
    }

    console.error("Expense Heads POST error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to create expense head",
      },
      { status: 500 }
    );
  }
}

// ======================================================
// PATCH: Edit / Activate / Deactivate Expense Head
// ======================================================

export async function PATCH(request) {
  try {
    const body = await request.json();

    const { id, name, isActive } = body;

    if (typeof id !== "string" || !id.trim()) {
      return NextResponse.json(
        {
          success: false,
          message: "Expense head ID is required",
        },
        { status: 400 }
      );
    }

    const data = {};

    // Update name
    if (name !== undefined) {
      if (
        typeof name !== "string" ||
        !name.trim() ||
        name.trim().length > 100
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid expense head name",
          },
          { status: 400 }
        );
      }

      data.name = name.trim();
    }

    // Activate / Deactivate
    if (isActive !== undefined) {
      if (typeof isActive !== "boolean") {
        return NextResponse.json(
          {
            success: false,
            message: "Invalid active status",
          },
          { status: 400 }
        );
      }

      data.isActive = isActive;
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Nothing to update",
        },
        { status: 400 }
      );
    }

    const updated = await prisma.expenseHead.update({
      where: { id: id.trim() },
      data,
    });

    return NextResponse.json({
      success: true,
      message: "Expense head updated successfully",
      data: updated,
    });
  } catch (error) {
    if (error.code === "P2002") {
      return NextResponse.json(
        {
          success: false,
          message: "Expense head name already exists",
        },
        { status: 409 }
      );
    }

    if (error.code === "P2025") {
      return NextResponse.json(
        {
          success: false,
          message: "Expense head not found",
        },
        { status: 404 }
      );
    }

    console.error("Expense Heads PATCH error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to update expense head",
      },
      { status: 500 }
    );
  }
}
