CREATE TABLE `muse_chat_turns` (
	`personId` text NOT NULL,
	`storeId` text NOT NULL,
	`nodeId` text NOT NULL,
	`canvasId` text NOT NULL,
	`turnId` text NOT NULL,
	`messageId` text NOT NULL,
	`state` text NOT NULL,
	PRIMARY KEY(`personId`, `storeId`, `nodeId`, `canvasId`),
	FOREIGN KEY (`personId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
