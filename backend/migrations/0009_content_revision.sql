CREATE TABLE "read"."content_revision" (
	"id" integer PRIMARY KEY NOT NULL,
	"revision" bigint NOT NULL,
	"as_of" timestamp with time zone NOT NULL,
	CONSTRAINT "content_revision_single_row" CHECK ("read"."content_revision"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "read"."question_removal_view" (
	"question_id" uuid PRIMARY KEY NOT NULL,
	"paper_id" uuid NOT NULL,
	"revision" bigint NOT NULL
);
--> statement-breakpoint
-- O que já estava publicado entra na revisão 1; as colunas novas não têm padrão para as linhas seguintes.
ALTER TABLE "read"."exam_paper_view" ADD COLUMN "revision" bigint DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "read"."exam_paper_view" ALTER COLUMN "revision" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "read"."question_view" ADD COLUMN "requires_connection" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "read"."question_view" ALTER COLUMN "requires_connection" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "read"."question_view" ADD COLUMN "revision" bigint DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "read"."question_view" ALTER COLUMN "revision" DROP DEFAULT;--> statement-breakpoint
UPDATE "read"."question_view" SET "requires_connection" = true
WHERE jsonb_path_exists("statement", '$[*] ? (@.kind == "image")') OR jsonb_path_exists("options", '$[*].content[*] ? (@.kind == "image")');--> statement-breakpoint
INSERT INTO "read"."content_revision" ("id", "revision", "as_of") SELECT 1, 1, now() WHERE EXISTS (SELECT 1 FROM "read"."exam_paper_view");
