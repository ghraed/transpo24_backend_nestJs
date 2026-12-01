ALTER TYPE "TransportRequestStatus" ADD VALUE 'PENDING_REPLACEMENT';

ALTER TABLE "transport_requests"
  ADD COLUMN "replacementForRequestId" TEXT,
  ADD COLUMN "isUrgent" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX "transport_requests_replacementForRequestId_key"
  ON "transport_requests"("replacementForRequestId");

ALTER TABLE "transport_requests"
  ADD CONSTRAINT "transport_requests_replacementForRequestId_fkey"
  FOREIGN KEY ("replacementForRequestId") REFERENCES "transport_requests"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
