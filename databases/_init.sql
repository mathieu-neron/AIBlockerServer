-- Video AI Status (aggregated from reports)
CREATE TABLE IF NOT EXISTS "video_ai_status" (
    "video_ai_status_id" TEXT(255) PRIMARY KEY,    -- Generated value: vid_<uuidv7 no hyphens>
    "video_id" TEXT(255) NOT NULL UNIQUE,          -- YouTube video ID (unprefixed)
    "video_id_hash" TEXT(255) NOT NULL,
    "total_report_count" INTEGER DEFAULT 0,
    "ai_likelihood" TEXT(255) DEFAULT 'low',       -- low/medium/high/very_high
    "content_type_summary" TEXT(255),              -- JSON array of most reported content types
    "last_updated" INTEGER NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1           -- Optimistic locking
);

CREATE INDEX IF NOT EXISTS "video_ai_status_video_id_idx" ON "video_ai_status"("video_id");
CREATE INDEX IF NOT EXISTS "video_ai_status_video_id_hash_idx" ON "video_ai_status"("video_id_hash");
CREATE INDEX IF NOT EXISTS "video_ai_status_ai_likelihood_idx" ON "video_ai_status"("ai_likelihood");

-- AI Content Reports
CREATE TABLE IF NOT EXISTS "ai_report" (
    "ai_report_id" TEXT(255) PRIMARY KEY,          -- Generated value: air_<uuidv7 no hyphens>
    "video_id" TEXT(255) NOT NULL,                 -- YouTube video ID (unprefixed)
    "video_id_hash" TEXT(255) NOT NULL,
    "user_id" TEXT(255) NOT NULL,
    "content_type" TEXT(255) NOT NULL,             -- thumbnail/narration/script/video/background_music/voice_clone/deepfake/effects
    "confidence_level" INTEGER DEFAULT 50,         -- 0-100
    "notes" TEXT(255),                             -- Optional user explanation
    "time_submitted" INTEGER NOT NULL,
    "locked" INTEGER DEFAULT 0,
    "hidden" INTEGER DEFAULT 0,
    "shadow_hidden" INTEGER DEFAULT 0
);

CREATE INDEX IF NOT EXISTS "ai_report_video_id_hash_idx" ON "ai_report"("video_id_hash");
CREATE INDEX IF NOT EXISTS "ai_report_video_id_idx" ON "ai_report"("video_id");
CREATE INDEX IF NOT EXISTS "ai_report_user_id_idx" ON "ai_report"("user_id");
CREATE INDEX IF NOT EXISTS "ai_report_content_type_idx" ON "ai_report"("content_type");

-- Aggregated votes per report
CREATE TABLE IF NOT EXISTS "ai_report_vote" (
    "ai_report_id" TEXT(255) PRIMARY KEY,          -- FK to ai_report
    "upvote_count" INTEGER DEFAULT 0,
    "downvote_count" INTEGER DEFAULT 0,
    "locked" INTEGER DEFAULT 0,
    "removed" INTEGER DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1           -- Optimistic locking
);

-- Votes on AI reports (private)
CREATE TABLE IF NOT EXISTS "vote" (
    "vote_id" TEXT(255) PRIMARY KEY,               -- Generated value: vot_<uuidv7 no hyphens>
    "ai_report_id" TEXT(255) NOT NULL,             -- FK to ai_report
    "user_id" TEXT(255) NOT NULL,
    "hashed_ip" TEXT(255) NOT NULL,
    "type" INTEGER NOT NULL,                       -- 1 = upvote, 0 = downvote
    "time_submitted" INTEGER NOT NULL,
    UNIQUE("ai_report_id", "user_id")
);

CREATE INDEX IF NOT EXISTS "vote_ai_report_id_idx" ON "vote"("ai_report_id");
CREATE INDEX IF NOT EXISTS "vote_user_id_idx" ON "vote"("user_id");

-- User statistics
CREATE TABLE IF NOT EXISTS "user_stat" (
    "user_stat_id" TEXT(255) PRIMARY KEY,          -- Generated value: usr_<uuidv7 no hyphens>
    "user_id" TEXT(255) NOT NULL UNIQUE,           -- External user ID
    "user_name" TEXT(255),
    "total_report_count" INTEGER DEFAULT 0,
    "total_vote_received_count" INTEGER DEFAULT 0,
    "reputation" REAL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1           -- Optimistic locking
);

CREATE INDEX IF NOT EXISTS "user_stat_user_id_idx" ON "user_stat"("user_id");

-- VIP users
CREATE TABLE IF NOT EXISTS "vip_user" (
    "user_id" TEXT(255) PRIMARY KEY                -- External user ID
);

-- Banned users
CREATE TABLE IF NOT EXISTS "banned_user" (
    "user_id" TEXT(255) PRIMARY KEY,               -- External user ID
    "reason" TEXT(255)
);
