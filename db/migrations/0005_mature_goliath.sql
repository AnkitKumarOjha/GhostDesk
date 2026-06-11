ALTER TABLE "ai_blacklist" ADD CONSTRAINT "ai_blacklist_phrase_unique" UNIQUE("phrase");
--> statement-breakpoint
-- Seed the AI-tell blacklist (SPEC §6.2). Idempotent via the unique phrase.
INSERT INTO "ai_blacklist" ("phrase", "kind") VALUES
  ('delve', 'phrase'),
  ('tapestry', 'phrase'),
  ('game-changer', 'phrase'),
  ('unlock', 'phrase'),
  ('unleash', 'phrase'),
  ('elevate', 'phrase'),
  ('harness', 'phrase'),
  ('leverage', 'phrase'),
  ('seamless', 'phrase'),
  ('robust', 'phrase'),
  ('navigate the landscape', 'phrase'),
  ('in today''s fast-paced world', 'phrase'),
  ('let that sink in', 'phrase'),
  ('here''s the kicker', 'phrase'),
  ('dive deep', 'phrase'),
  ('skyrocket', 'phrase'),
  ('revolutionize', 'phrase'),
  ('i''m humbled', 'phrase'),
  ('not_just_x_its_y', 'structural'),
  ('parallel_triad', 'structural'),
  ('emoji_bullet_spam', 'structural'),
  ('hashtag_wall', 'structural'),
  ('thoughts_ending', 'structural'),
  ('em_dash_overuse', 'structural'),
  ('one_line_per_sentence', 'structural')
ON CONFLICT ("phrase") DO NOTHING;
