CREATE TABLE "unclaimed_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"provider" text DEFAULT 'dodo' NOT NULL,
	"external_id" text,
	"plan" text,
	"founding" boolean DEFAULT false NOT NULL,
	"status" text,
	"current_period_end" timestamp with time zone,
	"customer_id" text,
	"payload" jsonb,
	"claimed_at" timestamp with time zone,
	"claimed_workspace_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "unclaimed_subscriptions_external_id_unique" UNIQUE("external_id")
);
--> statement-breakpoint
ALTER TABLE "unclaimed_subscriptions" ADD CONSTRAINT "unclaimed_subscriptions_claimed_workspace_id_workspaces_id_fk" FOREIGN KEY ("claimed_workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "unclaimed_subscriptions_email_idx" ON "unclaimed_subscriptions" USING btree ("email");--> statement-breakpoint
ALTER TABLE "unclaimed_subscriptions" ENABLE ROW LEVEL SECURITY;