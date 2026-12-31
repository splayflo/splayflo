CREATE TABLE `sync_docs` (
	`personId` text NOT NULL,
	`docId` text NOT NULL,
	`kind` text NOT NULL,
	`state` blob,
	`rowCount` integer NOT NULL,
	`lastSeq` integer NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`deletedAt` integer,
	`purgedAt` integer,
	`removedAt` integer,
	PRIMARY KEY(`personId`, `docId`)
);
--> statement-breakpoint
CREATE INDEX `sync_docs_last_seq_idx` ON `sync_docs` (`personId`,`lastSeq`);--> statement-breakpoint
CREATE TABLE `sync_people` (
	`personId` text PRIMARY KEY NOT NULL,
	`headSeq` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sync_store` (
	`storeId` text PRIMARY KEY NOT NULL,
	`createdAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sync_updates` (
	`personId` text NOT NULL,
	`seq` integer NOT NULL,
	`docId` text NOT NULL,
	`update` blob NOT NULL,
	`createdAt` integer NOT NULL,
	PRIMARY KEY(`personId`, `seq`)
);
--> statement-breakpoint
CREATE INDEX `sync_updates_doc_idx` ON `sync_updates` (`personId`,`docId`);