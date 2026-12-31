-- Earlier editors could save a completed reply under a different UUID.
-- A visible reply may be accepted explicitly without releasing modern delivery holds.
UPDATE muse_chat_turns SET state = 'legacy_complete' WHERE state = 'complete';--> statement-breakpoint
-- Earlier stream handlers could record failure before receiving final provider usage.
UPDATE muse_chat_turns SET state = 'interrupted' WHERE state IN ('failed', 'stopped');
