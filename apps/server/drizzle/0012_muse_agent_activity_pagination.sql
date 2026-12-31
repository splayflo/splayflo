DROP INDEX `muse_agent_activity_timeline_idx`;--> statement-breakpoint
ALTER TABLE `muse_agent_activity` ADD `supersededWires` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
CREATE INDEX `muse_agent_activity_timeline_idx` ON `muse_agent_activity` (`personId`,`storeId`,`canvasId`,`createdAt`,`id`);