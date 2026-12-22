
import { NextResponse } from "next/server";
import prisma from "../../../lib/prisma";

// GET: Fetch all active brands
export async function GET() {
  try {
    const brands = await prisma.brand.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
    });

    return NextResponse.json({
      success: true,
      count: brands.length,
      data: brands,
    });
  } catch (error) {
    console.error("Brands GET error:", error);

    return NextResponse.json(
      { success: false, message: "Failed to fetch brands" },
      { status: 500 }
    );
  }
}

// POST: Create a new brand
export async function POST(request) {
  try {
    const body = await request.json();
    const name =
      typeof body.name === "string" ? body.name.trim() : "";

    if (!name || name.length > 100) {
      return NextResponse.json(
        { success: false, message: "Valid brand name is required" },
        { status: 400 }
      );
    }

    const brand = await prisma.brand.create({
      data: { name, isActive: true },
    });

    return NextResponse.json(
      {
        success: true,
        message: "Brand created successfully",
        data: brand,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error.code === "P2002") {
      return NextResponse.json(
        { success: false, message: "Brand already exists" },
        { status: 409 }
      );
    }

    console.error("Brands POST error:", error);

    return NextResponse.json(
      { success: false, message: "Brand creation failed" },
      { status: 500 }
    );
  }
}
