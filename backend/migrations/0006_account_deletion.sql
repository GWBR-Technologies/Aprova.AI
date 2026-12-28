CREATE TABLE "write"."account_deletions" (
	"account_hash" "bytea" PRIMARY KEY NOT NULL,
	"requested_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone,
	"revocation" jsonb
);
--> statement-breakpoint
ALTER TABLE "write"."ai_usage" ALTER COLUMN "essay_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "write"."users" ADD COLUMN "status" text DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "write"."users" ADD CONSTRAINT "users_status_check" CHECK ("write"."users"."status" IN ('active', 'deleting'));--> statement-breakpoint
-- Os Workers continuam sem DELETE em write (0001). Esta função roda como dona das tabelas e só apaga
-- uma conta que a API já pôs em exclusão. Toda tabela nova com dados do aluno precisa entrar aqui, por
-- uma migração que a substitua; o teste de exclusão falha quando sobra alguma linha com user_id.
CREATE FUNCTION "write"."erase_account"("account" uuid) RETURNS void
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
--> statement-breakpoint
REVOKE ALL ON FUNCTION "write"."erase_account"(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION "write"."erase_account"(uuid) TO aprova_worker;
