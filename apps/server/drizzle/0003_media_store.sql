CREATE TABLE `media_files` (
	`hash` text PRIMARY KEY NOT NULL,
	`byteLength` integer NOT NULL,
	`mediaType` text NOT NULL,
	`createdAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `media_holders` (
	`personId` text NOT NULL,
	`hash` text NOT NULL,
	`source` text NOT NULL,
	`createdAt` integer NOT NULL,
	PRIMARY KEY(`personId`, `hash`),
	FOREIGN KEY (`personId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`hash`) REFERENCES `media_files`(`hash`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `media_holders_hash_idx` ON `media_holders` (`hash`);
