/*
  Warnings:

  - Added the required column `meta` to the `TurnLog` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Conversation" ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Premise" ADD COLUMN     "retractedAt" TIMESTAMP(3),
ADD COLUMN     "stepId" TEXT,
ALTER COLUMN "sourceMessageId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "TurnLog" ADD COLUMN     "meta" JSONB NOT NULL;
