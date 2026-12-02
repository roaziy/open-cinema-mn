CREATE TABLE "genres" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name_mn" text NOT NULL,
	"name_en" text NOT NULL,
	"tmdb_id" integer,
	"sort" integer DEFAULT 0 NOT NULL,
	"hidden" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "genres_slug_unique" UNIQUE("slug"),
	CONSTRAINT "genres_tmdb_id_unique" UNIQUE("tmdb_id")
);
--> statement-breakpoint
CREATE TABLE "movie_genres" (
	"movie_id" uuid NOT NULL,
	"genre_id" uuid NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "movie_genres_movie_id_genre_id_pk" PRIMARY KEY("movie_id","genre_id")
);
--> statement-breakpoint
ALTER TABLE "movie_genres" ADD CONSTRAINT "movie_genres_movie_id_movies_id_fk" FOREIGN KEY ("movie_id") REFERENCES "public"."movies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movie_genres" ADD CONSTRAINT "movie_genres_genre_id_genres_id_fk" FOREIGN KEY ("genre_id") REFERENCES "public"."genres"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
INSERT INTO "genres" ("slug", "name_mn", "name_en", "tmdb_id", "sort") VALUES
	('action', 'Тулаант', 'Action', 28, 10),
	('adventure', 'Адал явдалт', 'Adventure', 12, 20),
	('animation', 'Хүүхэлдэйн', 'Animation', 16, 30),
	('comedy', 'Инээдмийн', 'Comedy', 35, 40),
	('crime', 'Гэмт хэргийн', 'Crime', 80, 50),
	('documentary', 'Баримтат', 'Documentary', 99, 60),
	('drama', 'Драм', 'Drama', 18, 70),
	('family', 'Гэр бүлийн', 'Family', 10751, 80),
	('fantasy', 'Уран зөгнөлт', 'Fantasy', 14, 90),
	('history', 'Түүхэн', 'History', 36, 100),
	('horror', 'Аймшгийн', 'Horror', 27, 110),
	('music', 'Хөгжмийн', 'Music', 10402, 120),
	('mystery', 'Нууцлаг', 'Mystery', 9648, 130),
	('romance', 'Романтик', 'Romance', 10749, 140),
	('science-fiction', 'Шинжлэх ухааны уран зөгнөлт', 'Science Fiction', 878, 150),
	('tv-movie', 'ТВ кино', 'TV Movie', 10770, 160),
	('thriller', 'Сэтгэл түгшээх', 'Thriller', 53, 170),
	('war', 'Дайны', 'War', 10752, 180),
	('western', 'Вестерн', 'Western', 37, 190);--> statement-breakpoint
-- Old free-text genres become links: a text entry matches a genre by its English or Mongolian
-- name (trimmed, case-insensitive) or by the shorter Mongolian names the TMDB importer and the
-- demo seed used. Entries matching nothing ("Marvel", "Epic") are dropped; matches keep their
-- order as positions 0.., at most 5 per film like the admin allows. The `movies.genres` column
-- stays as it was for builds that still read it.
INSERT INTO "movie_genres" ("movie_id", "genre_id", "position")
SELECT "movie_id", "genre_id", ("rn" - 1)::int
FROM (
	SELECT "movie_id", "genre_id", row_number() OVER (PARTITION BY "movie_id" ORDER BY "ord") AS "rn"
	FROM (
		SELECT m."id" AS "movie_id", g."id" AS "genre_id", min(t."ord") AS "ord"
		FROM "movies" m
		CROSS JOIN LATERAL unnest(m."genres") WITH ORDINALITY AS t("name", "ord")
		JOIN (
			SELECT "slug", lower("name_en") AS "n" FROM "genres"
			UNION SELECT "slug", lower("name_mn") FROM "genres"
			UNION SELECT * FROM (VALUES
				('crime', 'гэмт хэрэг'),
				('family', 'гэр бүл'),
				('music', 'хөгжим'),
				('thriller', 'триллер'),
				('adventure', 'адал явдал'),
				('animation', 'хүүхэлдэйн кино')
			) AS a("slug", "n")
		) names ON names."n" = lower(btrim(t."name"))
		JOIN "genres" g ON g."slug" = names."slug"
		GROUP BY m."id", g."id"
	) found
) ranked
WHERE "rn" <= 5;
