CREATE TYPE "public"."age_rating" AS ENUM('G', 'PG', 'PG-13', 'R', 'NC-17');--> statement-breakpoint
-- Free-text ratings ("16+", "PG13", "-") become MPA labels, the way toAgeRating() in
-- src/shared/rating.ts reads them; anything that names no rating becomes PG-13.
ALTER TABLE "movies" ALTER COLUMN "age_rating" SET DATA TYPE "public"."age_rating" USING (CASE
  WHEN upper(regexp_replace("age_rating", '[\s_-]', '', 'g')) = 'NC17' THEN 'NC-17'
  WHEN upper(regexp_replace("age_rating", '[\s_-]', '', 'g')) = 'PG13' THEN 'PG-13'
  WHEN upper(regexp_replace("age_rating", '[\s_-]', '', 'g')) IN ('G', 'PG', 'R') THEN upper(regexp_replace("age_rating", '[\s_-]', '', 'g'))
  WHEN upper(regexp_replace("age_rating", '[\s_-]', '', 'g')) IN ('U', 'ALL', 'AL', 'TP', 'L') THEN 'G'
  WHEN substring("age_rating" from '\d{1,2}')::int < 6 THEN 'G'
  WHEN substring("age_rating" from '\d{1,2}')::int < 12 THEN 'PG'
  WHEN substring("age_rating" from '\d{1,2}')::int < 16 THEN 'PG-13'
  WHEN substring("age_rating" from '\d{1,2}')::int < 18 THEN 'R'
  WHEN substring("age_rating" from '\d{1,2}') IS NOT NULL THEN 'NC-17'
  ELSE 'PG-13'
END)::"public"."age_rating";--> statement-breakpoint
ALTER TABLE "movies" ADD COLUMN "short_synopsis" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "movies" ADD COLUMN "logo_url" text;
