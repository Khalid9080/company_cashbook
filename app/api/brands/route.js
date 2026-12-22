
import { NextResponse } from "next/server";
import prisma from "../../../lib/prisma";

// ======================================================
// GET: Fetch brands
// Default: Active brands only
// Management: ?includeInactive=true
// ======================================================

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);

    const includeInactive =
      searchParams.get("includeInactive") === "true";

    const brands = await prisma.brand.findMany({
      where: includeInactive
        ? {}
        : { isActive: true },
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
      {
        success: false,
        message: "Failed to fetch brands",
      },
      { status: 500 }
    );
  }
}

// ======================================================
// POST: Create a new brand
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
          message: "Valid brand name is required",
        },
        { status: 400 }
      );
    }

    const brand = await prisma.brand.create({
      data: {
        name,
        isActive: true,
      },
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
        {
          success: false,
          message: "Brand already exists",
        },
        { status: 409 }
      );
    }

    console.error("Brands POST error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Brand creation failed",
      },
      { status: 500 }
    );
  }
}

// ======================================================
// PATCH: Edit / Activate / Deactivate Brand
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
          message: "Brand ID is required",
        },
        { status: 400 }
      );
    }

    const data = {};

    // Update Brand Name
    if (Object.prototype.hasOwnProperty.call(body, "name")) {
      const name =
        typeof body.name === "string"
          ? body.name.trim()
          : "";

      if (!name || name.length > 100) {
        return NextResponse.json(
          {
            success: false,
            message: "Valid brand name is required",
          },
          { status: 400 }
        );
      }

      data.name = name;
    }

    // Activate / Deactivate Brand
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

    const existingBrand = await prisma.brand.findUnique({
      where: { id },
    });

    if (!existingBrand) {
      return NextResponse.json(
        {
          success: false,
          message: "Brand not found",
        },
        { status: 404 }
      );
    }

    const brand = await prisma.brand.update({
      where: { id },
      data,
    });

    return NextResponse.json({
      success: true,
      message: "Brand updated successfully",
      data: brand,
    });
  } catch (error) {
    if (error.code === "P2002") {
      return NextResponse.json(
        {
          success: false,
          message: "Brand name already exists",
        },
        { status: 409 }
      );
    }

    console.error("Brands PATCH error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Brand update failed",
      },
      { status: 500 }
    );
  }
}
