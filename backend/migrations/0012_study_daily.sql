CREATE TABLE "read"."study_daily" (
	"user_id" uuid NOT NULL,
	"day" date NOT NULL,
	"questions" integer NOT NULL,
	"focus_seconds" bigint NOT NULL,
	"mock_exams" integer NOT NULL,
	"essays" integer NOT NULL,
	"as_of" timestamp with time zone NOT NULL,
	CONSTRAINT "study_daily_user_id_day_pk" PRIMARY KEY("user_id","day")
);
--> statement-breakpoint
ALTER TABLE "write"."essays" ADD COLUMN "submitted_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "focus_sessions_user" ON "write"."focus_sessions" USING btree ("user_id");