CREATE TABLE `sync_cleanup` (
	`personId` text NOT NULL,
	`subject` text NOT NULL,
	`unusedSince` integer NOT NULL,
	PRIMARY KEY(`personId`, `subject`)
);
--> statement-breakpoint
DROP INDEX `sync_updates_doc_idx`;--> statement-breakpoint
CREATE INDEX `sync_updates_doc_idx` ON `sync_updates` (`personId`,`docId`,`seq`);