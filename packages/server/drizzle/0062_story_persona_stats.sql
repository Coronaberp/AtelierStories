ALTER TABLE user_world_personas ADD COLUMN IF NOT EXISTS starting_stats jsonb NOT NULL DEFAULT '{}';
