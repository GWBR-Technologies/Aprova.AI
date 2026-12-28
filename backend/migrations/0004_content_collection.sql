CREATE TABLE "write"."answer_keys" (
	"question_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"correct_option" text,
	"official_status" text NOT NULL,
	"source_url" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "answer_keys_question_id_version_pk" PRIMARY KEY("question_id","version"),
	CONSTRAINT "answer_keys_correct_option_check" CHECK ("write"."answer_keys"."correct_option" IN ('A', 'B', 'C', 'D', 'E'))
);
--> statement-breakpoint
CREATE TABLE "write"."content_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"content_version" integer NOT NULL,
	"content" jsonb NOT NULL,
	"content_hash" text NOT NULL,
	"imported_by" text NOT NULL,
	"imported_at" timestamp with time zone NOT NULL,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	CONSTRAINT "content_drafts_slug_unique" UNIQUE("slug"),
	CONSTRAINT "content_drafts_reviewer_check" CHECK ("write"."content_drafts"."reviewed_by" <> "write"."content_drafts"."imported_by")
);
--> statement-breakpoint
CREATE TABLE "read"."essay_theme_view" (
	"id" uuid PRIMARY KEY NOT NULL,
	"exam" text NOT NULL,
	"year" integer NOT NULL,
	"application" text NOT NULL,
	"position" integer NOT NULL,
	"title" text NOT NULL,
	"genre" text NOT NULL,
	"instructions" jsonb NOT NULL,
	"support_texts" jsonb NOT NULL,
	"support_texts_omitted" boolean NOT NULL,
	"source_url" text NOT NULL,
	"credit" text NOT NULL,
	"content_version" integer NOT NULL,
	"status" text NOT NULL,
	"aggregate_version" integer NOT NULL,
	"as_of" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "write"."essay_themes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"exam" text NOT NULL,
	"year" integer NOT NULL,
	"application" text NOT NULL,
	"position" integer NOT NULL,
	"title" text NOT NULL,
	"genre" text NOT NULL,
	"instructions" jsonb NOT NULL,
	"support_texts" jsonb NOT NULL,
	"support_texts_omitted" boolean NOT NULL,
	"source_url" text NOT NULL,
	"credit" text NOT NULL,
	"content_version" integer NOT NULL,
	"status" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "essay_themes_exam_year_application_position_unique" UNIQUE("exam","year","application","position"),
	CONSTRAINT "essay_themes_status_check" CHECK ("write"."essay_themes"."status" IN ('published', 'withdrawn'))
);
--> statement-breakpoint
CREATE TABLE "read"."exam_paper_view" (
	"id" uuid PRIMARY KEY NOT NULL,
	"exam" text NOT NULL,
	"year" integer NOT NULL,
	"application" text NOT NULL,
	"stage" text NOT NULL,
	"duration_minutes" integer NOT NULL,
	"question_count" integer NOT NULL,
	"complete" boolean NOT NULL,
	"content_version" integer NOT NULL,
	"status" text NOT NULL,
	"aggregate_version" integer NOT NULL,
	"as_of" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "write"."exam_papers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"exam" text NOT NULL,
	"year" integer NOT NULL,
	"application" text NOT NULL,
	"stage" text NOT NULL,
	"duration_minutes" integer NOT NULL,
	"question_count" integer NOT NULL,
	"complete" boolean NOT NULL,
	"content_version" integer NOT NULL,
	"status" text NOT NULL,
	"booklet" text NOT NULL,
	"retrieved_at" timestamp with time zone NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "exam_papers_exam_year_application_stage_unique" UNIQUE("exam","year","application","stage"),
	CONSTRAINT "exam_papers_status_check" CHECK ("write"."exam_papers"."status" IN ('published', 'withdrawn'))
);
--> statement-breakpoint
CREATE TABLE "write"."practice_answers" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"question_id" uuid NOT NULL,
	"selected_option" text NOT NULL,
	"answer_key_version" integer NOT NULL,
	"answered_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "read"."question_view" (
	"id" uuid PRIMARY KEY NOT NULL,
	"number" integer NOT NULL,
	"foreign_language" text,
	"area" text NOT NULL,
	"subject" text,
	"statement" jsonb NOT NULL,
	"options" jsonb NOT NULL,
	"explanation" jsonb,
	"source_url" text NOT NULL,
	"credit" text NOT NULL,
	"paper_id" uuid NOT NULL,
	"topic_id" uuid,
	"topic_name" text,
	"exam" text NOT NULL,
	"year" integer NOT NULL,
	"stage" text NOT NULL,
	"correct_option" text,
	"answer_key_version" integer NOT NULL,
	"sort_key" text NOT NULL,
	"as_of" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "write"."questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" integer NOT NULL,
	"foreign_language" text,
	"area" text NOT NULL,
	"subject" text,
	"statement" jsonb NOT NULL,
	"options" jsonb NOT NULL,
	"explanation" jsonb,
	"source_url" text NOT NULL,
	"credit" text NOT NULL,
	"paper_id" uuid NOT NULL,
	"topic_id" uuid,
	"explanation_author" text,
	"explanation_reviewer" text,
	"published" boolean NOT NULL,
	CONSTRAINT "questions_paper_id_number_foreign_language_unique" UNIQUE NULLS NOT DISTINCT("paper_id","number","foreign_language"),
	CONSTRAINT "questions_foreign_language_check" CHECK ("write"."questions"."foreign_language" IN ('en', 'es'))
);
--> statement-breakpoint
CREATE TABLE "write"."topics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subject" text NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "topics_subject_name_unique" UNIQUE("subject","name")
);
--> statement-breakpoint
ALTER TABLE "write"."answer_keys" ADD CONSTRAINT "answer_keys_question_id_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "write"."questions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "write"."practice_answers" ADD CONSTRAINT "practice_answers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "write"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "write"."practice_answers" ADD CONSTRAINT "practice_answers_answer_key_fk" FOREIGN KEY ("question_id","answer_key_version") REFERENCES "write"."answer_keys"("question_id","version") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "write"."questions" ADD CONSTRAINT "questions_paper_id_exam_papers_id_fk" FOREIGN KEY ("paper_id") REFERENCES "write"."exam_papers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "write"."questions" ADD CONSTRAINT "questions_topic_id_topics_id_fk" FOREIGN KEY ("topic_id") REFERENCES "write"."topics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "essay_theme_view_list" ON "read"."essay_theme_view" USING btree ("exam","year" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "exam_paper_view_list" ON "read"."exam_paper_view" USING btree ("exam","year" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "question_view_paper" ON "read"."question_view" USING btree ("paper_id");--> statement-breakpoint
CREATE INDEX "question_view_practice" ON "read"."question_view" USING btree ("exam","sort_key");