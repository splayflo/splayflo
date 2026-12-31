PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_muse_chat_turns` (
	`personId` text NOT NULL,
	`storeId` text NOT NULL,
	`nodeId` text NOT NULL,
	`canvasId` text NOT NULL,
	`turnId` text NOT NULL,
	`messageId` text NOT NULL,
	`state` text NOT NULL,
	PRIMARY KEY(`personId`, `storeId`, `nodeId`, `canvasId`, `messageId`),
	FOREIGN KEY (`personId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_muse_chat_turns`("personId", "storeId", "nodeId", "canvasId", "turnId", "messageId", "state") SELECT "personId", "storeId", "nodeId", "canvasId", "turnId", "messageId", "state" FROM `muse_chat_turns`;--> statement-breakpoint
DROP TABLE `muse_chat_turns`;--> statement-breakpoint
ALTER TABLE `__new_muse_chat_turns` RENAME TO `muse_chat_turns`;--> statement-breakpoint
PRAGMA foreign_keys=ON;