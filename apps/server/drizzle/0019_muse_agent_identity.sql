ALTER TABLE `muse_agent_activity` ADD `agentId` text;--> statement-breakpoint
ALTER TABLE `muse_agent_connections` ADD `credentialReference` text;--> statement-breakpoint
CREATE UNIQUE INDEX `muse_agent_credential_idx` ON `muse_agent_connections` (`credentialReference`);--> statement-breakpoint
ALTER TABLE `muse_agent_oauth_decisions` ADD `label` text;--> statement-breakpoint
ALTER TABLE `muse_agent_oauth_decisions` ADD `replaceReference` text;