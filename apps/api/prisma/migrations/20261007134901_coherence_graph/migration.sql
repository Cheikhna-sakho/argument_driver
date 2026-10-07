-- CreateEnum
CREATE TYPE "InferenceStatus" AS ENUM ('unchallenged', 'contested_justified', 'contested_unjustified');

-- CreateEnum
CREATE TYPE "DependencyStatus" AS ENUM ('proposed', 'confirmed', 'rejected');

-- CreateEnum
CREATE TYPE "IssueStatus" AS ENUM ('open', 'acknowledged', 'resolved');

-- AlterTable
ALTER TABLE "Premise" ADD COLUMN     "inference" "InferenceStatus" NOT NULL DEFAULT 'unchallenged',
ADD COLUMN     "inferenceReason" TEXT;

-- CreateTable
CREATE TABLE "PremiseDependency" (
    "premiseId" TEXT NOT NULL,
    "baseId" TEXT NOT NULL,
    "status" "DependencyStatus" NOT NULL DEFAULT 'proposed',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PremiseDependency_pkey" PRIMARY KEY ("premiseId","baseId")
);

-- CreateTable
CREATE TABLE "CoherenceIssue" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "premiseIds" TEXT[],
    "status" "IssueStatus" NOT NULL DEFAULT 'open',
    "raisedCount" INTEGER NOT NULL DEFAULT 0,
    "acknowledgedAt" TIMESTAMP(3),
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CoherenceIssue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PremiseDependency_baseId_idx" ON "PremiseDependency"("baseId");

-- CreateIndex
CREATE UNIQUE INDEX "CoherenceIssue_conversationId_key_key" ON "CoherenceIssue"("conversationId", "key");

-- AddForeignKey
ALTER TABLE "PremiseDependency" ADD CONSTRAINT "PremiseDependency_premiseId_fkey" FOREIGN KEY ("premiseId") REFERENCES "Premise"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PremiseDependency" ADD CONSTRAINT "PremiseDependency_baseId_fkey" FOREIGN KEY ("baseId") REFERENCES "Premise"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoherenceIssue" ADD CONSTRAINT "CoherenceIssue_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
