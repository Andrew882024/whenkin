-- CreateEnum
CREATE TYPE "schedule_mode" AS ENUM ('dates', 'weekdays');

-- CreateTable
CREATE TABLE "events" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "organizer_name" TEXT NOT NULL,
    "timezone" TEXT NOT NULL,
    "schedule_mode" "schedule_mode" NOT NULL DEFAULT 'dates',
    "slot_minutes" INTEGER NOT NULL DEFAULT 30,
    "schedule_revision" INTEGER NOT NULL DEFAULT 1,
    "write_revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_windows" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "event_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "ends_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "event_windows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "responses" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "timezone" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "responses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "availability" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "response_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "ends_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "availability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_retention_config" (
    "singleton" BOOLEAN NOT NULL DEFAULT true,
    "months" INTEGER NOT NULL,

    CONSTRAINT "event_retention_config_pkey" PRIMARY KEY ("singleton")
);

-- CreateIndex
CREATE INDEX "event_windows_event_id_idx" ON "event_windows"("event_id");

-- CreateIndex
CREATE INDEX "responses_event_id_idx" ON "responses"("event_id");

-- CreateIndex
CREATE INDEX "availability_response_id_idx" ON "availability"("response_id");

-- AddForeignKey
ALTER TABLE "event_windows" ADD CONSTRAINT "event_windows_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "responses" ADD CONSTRAINT "responses_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "availability" ADD CONSTRAINT "availability_response_id_fkey" FOREIGN KEY ("response_id") REFERENCES "responses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Added by hand: schema.prisma cannot express CHECK constraints or seed rows.
ALTER TABLE "events"
  ADD CONSTRAINT "events_title_check" CHECK (length("title") BETWEEN 1 AND 100),
  ADD CONSTRAINT "events_description_check" CHECK (length("description") <= 1000),
  ADD CONSTRAINT "events_organizer_name_check" CHECK (length("organizer_name") <= 60),
  ADD CONSTRAINT "events_slot_minutes_check" CHECK ("slot_minutes" IN (15, 30)),
  ADD CONSTRAINT "events_schedule_revision_check" CHECK ("schedule_revision" > 0),
  ADD CONSTRAINT "events_write_revision_check" CHECK ("write_revision" > 0);
ALTER TABLE "event_windows"
  ADD CONSTRAINT "event_windows_range_check" CHECK ("ends_at" > "starts_at");
ALTER TABLE "responses"
  ADD CONSTRAINT "responses_name_check" CHECK (length("name") BETWEEN 1 AND 60);
ALTER TABLE "availability"
  ADD CONSTRAINT "availability_range_check" CHECK ("ends_at" > "starts_at");
ALTER TABLE "event_retention_config"
  ADD CONSTRAINT "event_retention_config_singleton_check" CHECK ("singleton"),
  ADD CONSTRAINT "event_retention_config_months_check" CHECK ("months" BETWEEN 1 AND 1200);

INSERT INTO "event_retention_config" ("singleton", "months") VALUES (true, 12);
