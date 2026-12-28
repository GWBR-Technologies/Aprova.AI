CREATE TABLE "read"."content_asset_view" (
	"asset_id" text NOT NULL,
	"owner_id" uuid NOT NULL,
	CONSTRAINT "content_asset_view_asset_id_owner_id_pk" PRIMARY KEY("asset_id","owner_id")
);
--> statement-breakpoint
CREATE INDEX "content_asset_view_owner" ON "read"."content_asset_view" USING btree ("owner_id");