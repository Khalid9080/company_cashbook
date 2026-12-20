
import "dotenv/config";
import prisma from "../lib/prisma.js";
import type { Prisma } from "../generated/prisma/client";

const expenseMapping = {
  "Salary & Employee Expense": [
    "Advance Salary Paid",
    "Salary Paid to All Staff",
  ],

  "Utility Expense": [
    "Electricity Bill - Office",
    "Gas Bill - Office",
  ],

  "Communication Expense": [
    "Enterprise Mail Bill",
    "Internet Bill - Head Office & Warehouse",
    "Mobile Bill - GP - All Staff",
  ],

  "Office Expense": [
    "Cleaning Item Purchase",
    "Office Expenses",
    "Printing & Stationery Bill",
    "Stationery Exp.",
  ],

  "Rent Expense": [
    "Rent - Office",
    "Rent - Warehouse",
  ],

  "Transportation & Conveyance": [
    "Conveyance - Saif for Up/Down Bazar",
    "Conveyance - Up/Down",
    "Conveyance - W/House",
    "Transport Cost for Star Tech Goods Delivered",
    "Transportation for Goods Transfer Purpose",
  ],

  "Vehicle & Fuel Expense": [
    "Fuel & Gas - MD Sir Car",
  ],

  "Courier & Delivery Expense": [
    "Courier Bill - Sundarban",
    "Courier Bill - Sundarban (Replace Product)",
    "Courier Bill - Sundarban (Return Product)",
    "Transport Cost for Courier Booking Purpose",
  ],

  "Marketing Expense": [
    "Advertising (Face Book Boosting)",
    "Marketing Expenses - Dealer Visit",
  ],

  "Food & Refreshment": [
    "Bazar for Lunch",
    "Entertainment - Tea Bag Pur.2 Pkt.",
    "Entertainment - Tea Purchase for MD Sir",
    "Guest Entertainment - Office",
    "Guest Lunch Bill - Office (Dealer Persons)",
    "Lunch Bill - Office & Warehouse",
    "Snacks Bill - W/H",
  ],

  "Repair & Maintenance": [
    "Repair & Maintenance",
  ],

  "Bank Charges": [
    "Bank Charge - BBL",
    "Bank Charge - DBBL",
  ],

  "Donation & CSR": [
    "Donation",
  ],

  "Packaging & Dispatch Expense": [
    "Packing Charge for Cartup",
  ],
};

const transferParticulars = [
  "Cash Deposit to Bank",
  "Cash Withdraw from Brac",
  "Cash Withdraw from Dutch Bangla",
  "Petty Cash to Warehouse",
];

async function main() {
  console.log("Starting Expense Classification Seed...");

  const expectedExpenses = Object.values(expenseMapping).flat();

  if (expectedExpenses.length !== 37) {
    throw new Error("Expected exactly 37 expense particulars.");
  }

  if (new Set(expectedExpenses).size !== 37) {
    throw new Error("Duplicate expense particular found in mapping.");
  }

  const result = await prisma.$transaction(
    async (tx: Prisma.TransactionClient) => {

      // Verify all legacy PAYMENT particulars first
      const legacy = await tx.particular.findMany({
        where: { type: "PAYMENT" },
        select: { name: true },
      });

      const legacyNames = new Set(legacy.map((p) => p.name));

      const missing = [
        ...expectedExpenses,
        ...transferParticulars,
      ].filter((name) => !legacyNames.has(name));

      const unexpected = [...legacyNames].filter(
        (name) =>
          !expectedExpenses.includes(name) &&
          !transferParticulars.includes(name)
      );

      if (legacy.length !== 41 || missing.length || unexpected.length) {
        throw new Error(
          JSON.stringify({
            message: "Legacy Payment mapping verification failed",
            legacyCount: legacy.length,
            missing,
            unexpected,
          }, null, 2)
        );
      }

      // Verify all four transfer exclusions
      console.log("Legacy Payment Particulars verified: 41");
      console.log("Expense Particulars verified: 37");
      console.log("Transfer exclusions verified: 4");

      let createdHeads = 0;
      let createdParticulars = 0;

      for (const [headName, particularNames] of Object.entries(
        expenseMapping
      )) {
        const existingHead = await tx.expenseHead.findUnique({
          where: { name: headName },
        });

        const head = await tx.expenseHead.upsert({
          where: { name: headName },
          update: {},
          create: {
            name: headName,
            isActive: true,
          },
        });

        if (!existingHead) createdHeads++;

        for (const name of particularNames) {
          const existing = await tx.expenseParticular.findUnique({
            where: {
              name_expenseHeadId: {
                name,
                expenseHeadId: head.id,
              },
            },
          });

          await tx.expenseParticular.upsert({
            where: {
              name_expenseHeadId: {
                name,
                expenseHeadId: head.id,
              },
            },
            update: {},
            create: {
              name,
              expenseHeadId: head.id,
              isActive: true,
            },
          });

          if (!existing) createdParticulars++;
        }
      }

      return {
        createdHeads,
        createdParticulars,
        totalHeads: await tx.expenseHead.count(),
        totalParticulars: await tx.expenseParticular.count(),
        legacyParticulars: await tx.particular.count(),
        transactions: await tx.transaction.count(),
        transfers: await tx.transfer.count(),
      };
    }
  );

  console.log("\n===== EXPENSE SEED SUMMARY =====");
  console.table(result);

  const mapping = await prisma.expenseHead.findMany({
    orderBy: { name: "asc" },
    include: {
      particulars: {
        orderBy: { name: "asc" },
      },
    },
  });

  for (const head of mapping) {
    console.log(`\n${head.name} (${head.particulars.length})`);

    for (const particular of head.particulars) {
      console.log(`  - ${particular.name}`);
    }
  }

  console.log("\nExpense classification seed completed.");
}

main()
  .catch((error) => {
    console.error("Expense Seed Failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
