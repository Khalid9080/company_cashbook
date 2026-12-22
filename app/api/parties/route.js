
import { NextResponse } from "next/server";
import prisma from "../../../lib/prisma";

// ======================================================
// GET: Fetch parties
// Default: Active parties only
// Management: ?includeInactive=true
// ======================================================

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);

    const includeInactive =
      searchParams.get("includeInactive") === "true";

    const parties = await prisma.party.findMany({
      where: includeInactive
        ? {}
        : { isActive: true },
      orderBy: { name: "asc" },
    });

    return NextResponse.json({
      success: true,
      count: parties.length,
      data: parties,
    });
  } catch (error) {
    console.error("Parties GET error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch parties",
      },
      { status: 500 }
    );
  }
}

// ======================================================
// POST: Create a new party
// ======================================================

export async function POST(request) {
  try {
    const body = await request.json();

    const name =
      typeof body.name === "string"
        ? body.name.trim()
        : "";

    if (!name || name.length > 150) {
      return NextResponse.json(
        {
          success: false,
          message: "Valid party name is required",
        },
        { status: 400 }
      );
    }

    const party = await prisma.party.create({
      data: {
        name,
        isActive: true,
      },
    });

    return NextResponse.json(
      {
        success: true,
        message: "Party created successfully",
        data: party,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error.code === "P2002") {
      return NextResponse.json(
        {
          success: false,
          message: "Party already exists",
        },
        { status: 409 }
      );
    }

    console.error("Parties POST error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Party creation failed",
      },
      { status: 500 }
    );
  }
}

// ======================================================
// PATCH: Edit / Activate / Deactivate Party
// ======================================================

export async function PATCH(request) {
  try {
    const body = await request.json();

    const id =
      typeof body.id === "string"
        ? body.id.trim()
        : "";

    if (!id) {
      return NextResponse.json(
        {
          success: false,
          message: "Party ID is required",
        },
        { status: 400 }
      );
    }

    const data = {};

    // Update Party Name
    if (Object.prototype.hasOwnProperty.call(body, "name")) {
      const name =
        typeof body.name === "string"
          ? body.name.trim()
          : "";

      if (!name || name.length > 150) {
        return NextResponse.json(
          {
            success: false,
            message: "Valid party name is required",
          },
          { status: 400 }
        );
      }

      data.name = name;
    }

    // Activate / Deactivate Party
    if (Object.prototype.hasOwnProperty.call(body, "isActive")) {
      if (typeof body.isActive !== "boolean") {
        return NextResponse.json(
          {
            success: false,
            message: "isActive must be true or false",
          },
          { status: 400 }
        );
      }

      data.isActive = body.isActive;
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "No valid update data provided",
        },
        { status: 400 }
      );
    }

    const existingParty = await prisma.party.findUnique({
      where: { id },
    });

    if (!existingParty) {
      return NextResponse.json(
        {
          success: false,
          message: "Party not found",
        },
        { status: 404 }
      );
    }

    const party = await prisma.party.update({
      where: { id },
      data,
    });

    return NextResponse.json({
      success: true,
      message: "Party updated successfully",
      data: party,
    });
  } catch (error) {
    if (error.code === "P2002") {
      return NextResponse.json(
        {
          success: false,
          message: "Party name already exists",
        },
        { status: 409 }
      );
    }

    console.error("Parties PATCH error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Party update failed",
      },
      { status: 500 }
    );
  }
}
