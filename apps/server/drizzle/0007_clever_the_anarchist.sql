CREATE TABLE `published_pages` (
	`id` text PRIMARY KEY NOT NULL,
	`personId` text NOT NULL,
	`canvasId` text NOT NULL,
	`pictureHash` text NOT NULL,
	`depthHash` text NOT NULL,
	`convention` text NOT NULL,
	`name` text NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	FOREIGN KEY (`personId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `published_pages_person_idx` ON `published_pages` (`personId`);