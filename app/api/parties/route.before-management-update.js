
import { NextResponse } from "next/server";
import prisma from "../../../lib/prisma";

// GET: Fetch all active parties
export async function GET() {
  try {
    const parties = await prisma.party.findMany({
      where: { isActive: true },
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
      { success: false, message: "Failed to fetch parties" },
      { status: 500 }
    );
  }
}

// POST: Create a new party
export async function POST(request) {
  try {
    const body = await request.json();

    const name =
      typeof body.name === "string" ? body.name.trim() : "";

    if (!name || name.length > 150) {
      return NextResponse.json(
        { success: false, message: "Valid party name is required" },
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
        { success: false, message: "Party already exists" },
        { status: 409 }
      );
    }

    console.error("Parties POST error:", error);

    return NextResponse.json(
      { success: false, message: "Party creation failed" },
      { status: 500 }
    );
  }
}
