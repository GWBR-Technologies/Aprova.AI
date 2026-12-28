CREATE TABLE "write"."push_tokens" (
	"token" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "write"."push_tokens" ADD CONSTRAINT "push_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "write"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "push_tokens_user" ON "write"."push_tokens" USING btree ("user_id");--> statement-breakpoint
-- Exceção ao "Workers não apagam no write store" da 0001: quem descobre que o aparelho saiu do ar é o
-- Worker de avisos, e o token inválido precisa ser removido.
GRANT DELETE ON "write"."push_tokens" TO aprova_worker;
