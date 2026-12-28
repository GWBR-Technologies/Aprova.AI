CREATE TABLE "write"."consents" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"command_id" uuid NOT NULL,
	"purpose" text NOT NULL,
	"version" text NOT NULL,
	"granted" boolean NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	CONSTRAINT "consents_purpose_check" CHECK ("write"."consents"."purpose" IN ('essay_ai'))
);
--> statement-breakpoint
ALTER TABLE "write"."essays" ALTER COLUMN "text" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "write"."ai_usage" ADD COLUMN "step" text DEFAULT 'correction' NOT NULL;--> statement-breakpoint
ALTER TABLE "read"."essay_view" ADD COLUMN "theme_id" uuid;--> statement-breakpoint
ALTER TABLE "read"."essay_view" ADD COLUMN "transcript" text;--> statement-breakpoint
ALTER TABLE "write"."essays" ADD COLUMN "theme_id" uuid;--> statement-breakpoint
ALTER TABLE "write"."essays" ADD COLUMN "theme_version" integer;--> statement-breakpoint
ALTER TABLE "write"."essays" ADD COLUMN "page_count" integer;--> statement-breakpoint
ALTER TABLE "write"."essays" ADD COLUMN "quota_refunded" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "write"."consents" ADD CONSTRAINT "consents_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "write"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "consents_user_purpose" ON "write"."consents" USING btree ("user_id","purpose","id" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "write"."essays" ADD CONSTRAINT "essays_theme_id_essay_themes_id_fk" FOREIGN KEY ("theme_id") REFERENCES "write"."essay_themes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "write"."ai_usage" ADD CONSTRAINT "ai_usage_step_check" CHECK ("write"."ai_usage"."step" IN ('transcription', 'correction'));--> statement-breakpoint
-- Toda falha já devolvia a cota: as redações antigas entram na contagem de envios sem correção.
UPDATE "write"."essays" SET "quota_refunded" = true WHERE "status" = 'failed';--> statement-breakpoint
-- O histórico de consentimento só recebe inserções: ninguém altera um aceite já gravado.
REVOKE UPDATE ON "write"."consents" FROM aprova_api, aprova_worker;
