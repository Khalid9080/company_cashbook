-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN     "brandId" TEXT,
ADD COLUMN     "expenseParticularId" TEXT,
ADD COLUMN     "partyId" TEXT,
ALTER COLUMN "particularId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "Brand" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Brand_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Party" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Party_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseHead" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExpenseHead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseParticular" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "expenseHeadId" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExpenseParticular_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Brand_name_key" ON "Brand"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Party_name_key" ON "Party"("name");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseHead_name_key" ON "ExpenseHead"("name");

-- CreateIndex
CREATE INDEX "ExpenseParticular_expenseHeadId_isActive_idx" ON "ExpenseParticular"("expenseHeadId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseParticular_name_expenseHeadId_key" ON "ExpenseParticular"("name", "expenseHeadId");

-- CreateIndex
CREATE INDEX "Account_accountType_isActive_idx" ON "Account"("accountType", "isActive");

-- CreateIndex
CREATE INDEX "Transaction_brandId_transactionDate_idx" ON "Transaction"("brandId", "transactionDate");

-- CreateIndex
CREATE INDEX "Transaction_partyId_transactionDate_idx" ON "Transaction"("partyId", "transactionDate");

-- CreateIndex
CREATE INDEX "Transaction_expenseParticularId_transactionDate_idx" ON "Transaction"("expenseParticularId", "transactionDate");

-- AddForeignKey
ALTER TABLE "ExpenseParticular" ADD CONSTRAINT "ExpenseParticular_expenseHeadId_fkey" FOREIGN KEY ("expenseHeadId") REFERENCES "ExpenseHead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "Party"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_expenseParticularId_fkey" FOREIGN KEY ("expenseParticularId") REFERENCES "ExpenseParticular"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
