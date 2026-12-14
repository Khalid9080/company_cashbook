
import { NextResponse } from "next/server";
import prisma from "../../../../lib/prisma";
import seedData from "../../../../prisma/particulars-seed.json";

export async function POST() {
  try {
    // Prevent seeding in production
    if (process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { success: false, message: "Seeding is disabled in production" },
        { status: 403 }
      );
    }

    const receivedData = seedData.received.map((name) => ({
      name,
      type: "RECEIVED",
    }));

    const paymentData = seedData.payment.map((name) => ({
      name,
      type: "PAYMENT",
    }));

    // Insert both lists safely
    const [received, payment] = await prisma.$transaction([
      prisma.particular.createMany({
        data: receivedData,
        skipDuplicates: true,
      }),
      prisma.particular.createMany({
        data: paymentData,
        skipDuplicates: true,
      }),
    ]);

    const total = await prisma.particular.count();

    return NextResponse.json({
      success: true,
      message: "Particulars imported successfully",
      receivedCreated: received.count,
      paymentCreated: payment.count,
      totalParticulars: total,
    });
  } catch (error) {
    console.error("Particular seeding error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Particular import failed",
      },
      { status: 500 }
    );
  }
}
