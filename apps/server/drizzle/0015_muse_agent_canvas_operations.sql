ALTER TABLE `muse_agent_connections` ADD `canvasOperations` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `muse_agent_connections` ADD `execution` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `muse_agent_oauth_decisions` ADD `canvasOperations` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `muse_agent_oauth_decisions` ADD `execution` integer DEFAULT false NOT NULL;