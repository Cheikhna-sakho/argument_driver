-- CreateEnum
CREATE TYPE "PremiseKind" AS ENUM ('stated', 'implicit', 'factual');

-- AlterTable
ALTER TABLE "Premise" ADD COLUMN     "kind" "PremiseKind";
