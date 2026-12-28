CREATE TABLE "read"."focus_daily" (
	"user_id" uuid NOT NULL,
	"day" date NOT NULL,
	"method" text NOT NULL,
	"sessions" integer NOT NULL,
	"completed_sessions" integer NOT NULL,
	"focus_seconds" bigint NOT NULL,
	"longest_focus_seconds" integer NOT NULL,
	"as_of" timestamp with time zone NOT NULL,
	CONSTRAINT "focus_daily_user_id_day_method_pk" PRIMARY KEY("user_id","day","method")
);
--> statement-breakpoint
CREATE TABLE "write"."focus_sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"method" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"focus_seconds" integer NOT NULL,
	"break_seconds" integer NOT NULL,
	"completed" boolean NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	CONSTRAINT "focus_sessions_method_check" CHECK ("write"."focus_sessions"."method" IN ('pomodoro', '52-17', 'flowtime')),
	CONSTRAINT "focus_sessions_seconds_check" CHECK ("write"."focus_sessions"."focus_seconds" > 0 AND "write"."focus_sessions"."break_seconds" >= 0)
);
--> statement-breakpoint
CREATE TABLE "read"."study_profile_view" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"target_exam" text,
	"exam_horizon" text,
	"exam_horizon_set_at" timestamp with time zone,
	"daily_study_minutes" integer,
	"hardest_area" text,
	"score_goal_enem" integer,
	"score_goal_fuvest" integer,
	"score_goal_unicamp" integer,
	"push_enabled" boolean,
	"daily_reminder_enabled" boolean,
	"pomodoro" jsonb,
	"aggregate_version" integer NOT NULL,
	"as_of" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "write"."study_profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"target_exam" text,
	"exam_horizon" text,
	"exam_horizon_set_at" timestamp with time zone,
	"daily_study_minutes" integer,
	"hardest_area" text,
	"score_goal_enem" integer,
	"score_goal_fuvest" integer,
	"score_goal_unicamp" integer,
	"push_enabled" boolean,
	"daily_reminder_enabled" boolean,
	"pomodoro" jsonb,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "study_profiles_target_exam_check" CHECK ("write"."study_profiles"."target_exam" IN ('enem', 'fuvest', 'unicamp', 'outros')),
	CONSTRAINT "study_profiles_exam_horizon_check" CHECK ("write"."study_profiles"."exam_horizon" IN ('up-to-3-months', '3-to-6-months', 'over-6-months', 'undecided')),
	CONSTRAINT "study_profiles_daily_minutes_check" CHECK ("write"."study_profiles"."daily_study_minutes" IN (30, 60, 120, 180)),
	CONSTRAINT "study_profiles_hardest_area_check" CHECK ("write"."study_profiles"."hardest_area" IN ('linguagens', 'matematica', 'natureza', 'humanas')),
	CONSTRAINT "study_profiles_score_goals_check" CHECK ("write"."study_profiles"."score_goal_enem" BETWEEN 0 AND 1000 AND "write"."study_profiles"."score_goal_fuvest" BETWEEN 0 AND 1000 AND "write"."study_profiles"."score_goal_unicamp" BETWEEN 0 AND 1000)
);
--> statement-breakpoint
CREATE TABLE "write"."study_schedule_blocks" (
	"user_id" uuid NOT NULL,
	"block_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"title" text NOT NULL,
	"start_time" time NOT NULL,
	"duration_minutes" integer NOT NULL,
	"weekdays" smallint[] NOT NULL,
	"exam" text NOT NULL,
	CONSTRAINT "study_schedule_blocks_user_id_block_id_pk" PRIMARY KEY("user_id","block_id"),
	CONSTRAINT "study_schedule_blocks_duration_check" CHECK ("write"."study_schedule_blocks"."duration_minutes" BETWEEN 1 AND 1440),
	CONSTRAINT "study_schedule_blocks_exam_check" CHECK ("write"."study_schedule_blocks"."exam" IN ('enem', 'fuvest', 'unicamp', 'outros'))
);
--> statement-breakpoint
CREATE TABLE "read"."study_schedule_view" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"weekdays" smallint[] NOT NULL,
	"blocks" jsonb NOT NULL,
	"aggregate_version" integer NOT NULL,
	"as_of" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "write"."study_schedules" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"weekdays" smallint[] NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "write"."focus_sessions" ADD CONSTRAINT "focus_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "write"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "write"."study_profiles" ADD CONSTRAINT "study_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "write"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "write"."study_schedule_blocks" ADD CONSTRAINT "study_schedule_blocks_user_id_study_schedules_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "write"."study_schedules"("user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "write"."study_schedules" ADD CONSTRAINT "study_schedules_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "write"."users"("id") ON DELETE no action ON UPDATE no action;