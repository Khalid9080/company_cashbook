
import { NextResponse } from "next/server";
import prisma from "../../../lib/prisma";

// GET: Fetch particulars
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type");

    if (type && !["RECEIVED", "PAYMENT"].includes(type)) {
      return NextResponse.json(
        { success: false, message: "Invalid particular type" },
        { status: 400 }
      );
    }

    const particulars = await prisma.particular.findMany({
      where: {
        isActive: true,
        ...(type ? { type } : {}),
      },
      orderBy: { name: "asc" },
    });

    return NextResponse.json({
      success: true,
      count: particulars.length,
      data: particulars,
    });
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { success: false, message: "Failed to fetch particulars" },
      { status: 500 }
    );
  }
}

// POST: Create a particular
export async function POST(request) {
  try {
    const body = await request.json();

    const name =
      typeof body.name === "string" ? body.name.trim() : "";

    const type = body.type;

    if (!name || !["RECEIVED", "PAYMENT"].includes(type)) {
      return NextResponse.json(
        { success: false, message: "Invalid particular information" },
        { status: 400 }
      );
    }

    const particular = await prisma.particular.create({
      data: { name, type },
    });

    return NextResponse.json(
      {
        success: true,
        message: "Particular created successfully",
        data: particular,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error.code === "P2002") {
      return NextResponse.json(
        { success: false, message: "Particular already exists" },
        { status: 409 }
      );
    }

    console.error(error);

    return NextResponse.json(
      { success: false, message: "Particular creation failed" },
      { status: 500 }
    );
  }
}
