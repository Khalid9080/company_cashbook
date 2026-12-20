
import "dotenv/config";
import prisma from "../lib/prisma.js";
import type { Prisma } from "../generated/prisma/client";

async function main() {
  console.log("Starting Brand and Party Seed...");

  const result = await prisma.$transaction(
  async (tx: Prisma.TransactionClient) => {
    // Create initial brands without overwriting existing records
    for (const name of ["XO", "Kieslect"]) {
      await tx.brand.upsert({
        where: { name },
        update: {},
        create: { name, isActive: true },
      });
    }

    // Read legacy Received Particulars
    const legacyParties = await tx.particular.findMany({
      where: { type: "RECEIVED" },
      select: {
        name: true,
        isActive: true,
      },
      orderBy: { name: "asc" },
    });

    let created = 0;
    let existing = 0;

    for (const oldParty of legacyParties) {
      const found = await tx.party.findUnique({
        where: { name: oldParty.name },
        select: { id: true },
      });

      if (found) {
        existing++;
        continue;
      }

      await tx.party.create({
        data: {
          name: oldParty.name,
          isActive: oldParty.isActive,
        },
      });

      created++;
    }

     return {
      legacyCount: legacyParties.length,
      created,
      existing,
      total: await tx.party.count(),
      brands: await tx.brand.findMany({
        orderBy: { name: "asc" },
      }),
    };
  }
);

  console.log("\n===== SEED SUMMARY =====");
  console.log("Legacy Received Particulars:", result.legacyCount);
  console.log("New Parties Created:", result.created);
  console.log("Existing Parties:", result.existing);
  console.log("Total Parties:", result.total);

  console.table(result.brands);
  console.log("Seed completed successfully.");
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
