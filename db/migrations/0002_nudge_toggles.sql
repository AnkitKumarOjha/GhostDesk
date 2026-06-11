ALTER TABLE "approval_links" ADD COLUMN "nudges_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "nudges_enabled" boolean DEFAULT true NOT NULL;