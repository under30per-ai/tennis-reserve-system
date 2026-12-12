ALTER TABLE "products" ADD COLUMN "image_urls" jsonb DEFAULT '[]' NOT NULL;--> statement-breakpoint
UPDATE "products" SET "image_urls" = jsonb_build_array("image_url") WHERE "image_url" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN IF EXISTS "image_url";
