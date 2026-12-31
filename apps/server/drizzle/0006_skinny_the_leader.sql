CREATE TABLE `sync_version_docs` (
	`personId` text NOT NULL,
	`versionId` text NOT NULL,
	`docId` text NOT NULL,
	`before` blob,
	`copy` blob,
	`beforeVector` blob,
	`copyVector` blob,
	`beforeCards` integer,
	`copyCards` integer,
	`copyDeleted` integer,
	`references` text NOT NULL,
	`savedAt` integer NOT NULL,
	PRIMARY KEY(`personId`, `versionId`, `docId`)
);
--> statement-breakpoint
CREATE INDEX `sync_version_docs_saved_idx` ON `sync_version_docs` (`personId`,`savedAt`,`versionId`,`docId`);--> statement-breakpoint
CREATE TABLE `sync_versions` (
	`personId` text NOT NULL,
	`versionId` text NOT NULL,
	`canvasId` text NOT NULL,
	`reason` text NOT NULL,
	`deletedBy` text,
	`reconnectId` text,
	`device` text NOT NULL,
	`canvasName` text,
	`restoredAs` text,
	`restoredName` text,
	`restoredSide` text,
	`restoredFromReason` text,
	`restoredFromDevice` text,
	`bytes` integer NOT NULL,
	`createdAt` integer NOT NULL,
	PRIMARY KEY(`personId`, `versionId`)
);
--> statement-breakpoint
CREATE INDEX `sync_versions_canvas_idx` ON `sync_versions` (`personId`,`canvasId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `sync_versions_reconnect_idx` ON `sync_versions` (`personId`,`reconnectId`,`canvasId`);--> statement-breakpoint
CREATE INDEX `sync_versions_age_idx` ON `sync_versions` (`personId`,`createdAt`,`versionId`);--> statement-breakpoint
ALTER TABLE `sync_docs` ADD `deletedName` text;