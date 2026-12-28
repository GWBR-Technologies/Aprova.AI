CREATE TABLE "read"."question_progress" (
	"user_id" uuid NOT NULL,
	"question_id" uuid NOT NULL,
	"exam" text NOT NULL,
	"area" text NOT NULL,
	"subject" text,
	"selected_option" text NOT NULL,
	"answered_at" timestamp with time zone NOT NULL,
	"correct" boolean,
	"streak" integer NOT NULL,
	"times_wrong" integer NOT NULL,
	"last_wrong_at" timestamp with time zone,
	"due_on" date,
	"answer_key_version" integer NOT NULL,
	"as_of" timestamp with time zone NOT NULL,
	CONSTRAINT "question_progress_user_id_question_id_pk" PRIMARY KEY("user_id","question_id")
);
--> statement-breakpoint
CREATE INDEX "question_progress_question" ON "read"."question_progress" USING btree ("question_id");--> statement-breakpoint
CREATE INDEX "mock_exams_user" ON "write"."mock_exams" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "practice_answers_user" ON "write"."practice_answers" USING btree ("user_id","question_id");