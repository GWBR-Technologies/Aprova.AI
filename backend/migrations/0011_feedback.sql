CREATE TABLE "write"."feedback" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"message" text,
	"question_id" uuid,
	"answer_key_version" integer,
	"selected_option" text,
	"screen" text NOT NULL,
	"content_revision" bigint NOT NULL,
	"app_version" text NOT NULL,
	"platform" text NOT NULL,
	"os_version" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone NOT NULL,
	CONSTRAINT "feedback_reason_check" CHECK ("write"."feedback"."reason" IN ('answer_key', 'text', 'image', 'subject', 'other'))
);
--> statement-breakpoint
ALTER TABLE "write"."feedback" ADD CONSTRAINT "feedback_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "write"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "feedback_received" ON "write"."feedback" USING btree ("received_at","id");--> statement-breakpoint
CREATE INDEX "feedback_user" ON "write"."feedback" USING btree ("user_id","received_at");--> statement-breakpoint
-- A função da migração 0010, com a tabela nova. O dono e as permissões dela não mudam.
CREATE OR REPLACE FUNCTION "write"."erase_account"("account" uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- As sessões vêm antes da conta, na mesma ordem do refresh, para os dois não se bloquearem.
  DELETE FROM "write"."refresh_tokens" WHERE "user_id" = "account";
  PERFORM 1 FROM "write"."users" u WHERE u."id" = "account" AND u."status" = 'deleting' FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Conta inexistente ou fora de exclusão';
  END IF;

  -- O custo da IA fica, sem vínculo com a redação.
  UPDATE "write"."ai_usage" SET "essay_id" = NULL
    WHERE "essay_id" IN (SELECT e."id" FROM "write"."essays" e WHERE e."user_id" = "account");
  DELETE FROM "write"."essays" WHERE "user_id" = "account";
  DELETE FROM "write"."essay_quota" WHERE "user_id" = "account";
  DELETE FROM "write"."consents" WHERE "user_id" = "account";
  DELETE FROM "write"."entitlements" WHERE "user_id" = "account";
  DELETE FROM "write"."subscriptions" WHERE "user_id" = "account";
  DELETE FROM "write"."feedback" WHERE "user_id" = "account";
  DELETE FROM "write"."mock_exams" WHERE "user_id" = "account";
  DELETE FROM "write"."practice_answers" WHERE "user_id" = "account";
  DELETE FROM "write"."question_answers" WHERE "user_id" = "account";
  DELETE FROM "write"."focus_sessions" WHERE "user_id" = "account";
  DELETE FROM "write"."routine_progress" WHERE "user_id" = "account";
  DELETE FROM "write"."study_schedule_blocks" WHERE "user_id" = "account";
  DELETE FROM "write"."study_schedules" WHERE "user_id" = "account";
  DELETE FROM "write"."study_profiles" WHERE "user_id" = "account";
  DELETE FROM "write"."command_log" WHERE "user_id" = "account";
  -- O pedido de exclusão fica até a limpeza do outbox: ele permite retomar a revogação no provedor.
  DELETE FROM "write"."outbox"
    WHERE "event_type" <> 'AccountDeletionRequested'
      AND "account"::text IN ("envelope" #>> '{payload,userId}', "envelope" #>> '{payload,original,payload,userId}');
  DELETE FROM "write"."push_tokens" WHERE "user_id" = "account";
  DELETE FROM "write"."users" WHERE "id" = "account";
END
$$;
