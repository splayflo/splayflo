CREATE TABLE `muse_agent_activity` (
	`personId` text NOT NULL,
	`storeId` text NOT NULL,
	`canvasId` text NOT NULL,
	`id` text NOT NULL,
	`sharingRevision` integer NOT NULL,
	`label` text NOT NULL,
	`summary` text NOT NULL,
	`focus` text NOT NULL,
	`createdAt` integer NOT NULL,
	`undoDeadline` integer NOT NULL,
	`inverse` text,
	`undoState` text DEFAULT 'available' NOT NULL,
	PRIMARY KEY(`personId`, `storeId`, `canvasId`, `id`),
	FOREIGN KEY (`personId`,`storeId`,`canvasId`) REFERENCES `muse_agent_canvases`(`personId`,`storeId`,`canvasId`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `muse_agent_activity_timeline_idx` ON `muse_agent_activity` (`personId`,`storeId`,`canvasId`,`createdAt`);--> statement-breakpoint
CREATE TABLE `muse_agent_canvases` (
	`personId` text NOT NULL,
	`storeId` text NOT NULL,
	`canvasId` text NOT NULL,
	`eligibility` text NOT NULL,
	`enrollmentId` text,
	`enrollmentAt` integer,
	`sharingRevision` integer DEFAULT 1 NOT NULL,
	`audienceRevision` integer DEFAULT 0 NOT NULL,
	`feedSequence` integer DEFAULT 0 NOT NULL,
	`retiredAt` integer,
	PRIMARY KEY(`personId`, `storeId`, `canvasId`),
	FOREIGN KEY (`personId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `muse_agent_connections` (
	`id` text NOT NULL,
	`personId` text NOT NULL,
	`storeId` text NOT NULL,
	`clientId` text NOT NULL,
	`label` text NOT NULL,
	`connectedAt` integer NOT NULL,
	`revokedAt` integer,
	PRIMARY KEY(`personId`, `storeId`, `id`),
	FOREIGN KEY (`personId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `muse_agent_connections_id_unique` ON `muse_agent_connections` (`id`);--> statement-breakpoint
CREATE TABLE `muse_agent_edit_receipts` (
	`personId` text NOT NULL,
	`storeId` text NOT NULL,
	`canvasId` text NOT NULL,
	`grantId` text NOT NULL,
	`requestId` text NOT NULL,
	`sharingRevision` integer NOT NULL,
	`fingerprint` text NOT NULL,
	`outcome` text NOT NULL,
	PRIMARY KEY(`personId`, `storeId`, `canvasId`, `grantId`, `requestId`),
	FOREIGN KEY (`personId`,`storeId`,`canvasId`,`grantId`) REFERENCES `muse_agent_grants`(`personId`,`storeId`,`canvasId`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `muse_agent_feed` (
	`personId` text NOT NULL,
	`storeId` text NOT NULL,
	`canvasId` text NOT NULL,
	`sequence` integer NOT NULL,
	`grantId` text,
	`effect` text NOT NULL,
	`changeId` text,
	`recordedAt` integer NOT NULL,
	PRIMARY KEY(`personId`, `storeId`, `canvasId`, `sequence`),
	FOREIGN KEY (`personId`,`storeId`,`canvasId`) REFERENCES `muse_agent_canvases`(`personId`,`storeId`,`canvasId`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`personId`,`storeId`,`canvasId`,`grantId`) REFERENCES `muse_agent_grants`(`personId`,`storeId`,`canvasId`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `muse_agent_grants` (
	`id` text NOT NULL,
	`personId` text NOT NULL,
	`storeId` text NOT NULL,
	`canvasId` text NOT NULL,
	`connectionId` text NOT NULL,
	`role` text NOT NULL,
	`revision` integer NOT NULL,
	`selection` text NOT NULL,
	`sharedAt` integer NOT NULL,
	`revokedAt` integer,
	PRIMARY KEY(`personId`, `storeId`, `canvasId`, `id`),
	FOREIGN KEY (`personId`,`storeId`,`canvasId`) REFERENCES `muse_agent_canvases`(`personId`,`storeId`,`canvasId`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`personId`,`storeId`,`connectionId`) REFERENCES `muse_agent_connections`(`personId`,`storeId`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `muse_agent_grant_active_idx` ON `muse_agent_grants` (`personId`,`storeId`,`canvasId`,`connectionId`) WHERE "muse_agent_grants"."revokedAt" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `muse_agent_grants_personId_storeId_canvasId_connectionId_revision_unique` ON `muse_agent_grants` (`personId`,`storeId`,`canvasId`,`connectionId`,`revision`);--> statement-breakpoint
CREATE TABLE `muse_agent_management_receipts` (
	`personId` text NOT NULL,
	`storeId` text NOT NULL,
	`target` text NOT NULL,
	`requestId` text NOT NULL,
	`fingerprint` text NOT NULL,
	`outcome` text NOT NULL,
	`recordedAt` integer NOT NULL,
	PRIMARY KEY(`personId`, `storeId`, `target`, `requestId`)
);
--> statement-breakpoint
CREATE TABLE `muse_agent_prompt_mutations` (
	`personId` text NOT NULL,
	`storeId` text NOT NULL,
	`canvasId` text NOT NULL,
	`changeId` text NOT NULL,
	`kind` text NOT NULL,
	`nodeId` text NOT NULL,
	`incarnationClient` integer NOT NULL,
	`incarnationClock` integer NOT NULL,
	`field` text NOT NULL,
	`beforeRevision` text NOT NULL,
	`afterRevision` text NOT NULL,
	`before` text NOT NULL,
	`after` text NOT NULL,
	`recordedAt` integer NOT NULL,
	PRIMARY KEY(`personId`, `storeId`, `canvasId`, `changeId`, `kind`, `nodeId`, `field`),
	FOREIGN KEY (`personId`,`storeId`,`canvasId`,`changeId`) REFERENCES `muse_agent_activity`(`personId`,`storeId`,`canvasId`,`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `muse_agent_prompt_mutations_node_idx` ON `muse_agent_prompt_mutations` (`personId`,`storeId`,`canvasId`,`nodeId`,`field`,`recordedAt`);--> statement-breakpoint
CREATE TABLE `muse_agent_replacement_rows` (
	`personId` text NOT NULL,
	`storeId` text NOT NULL,
	`canvasId` text NOT NULL,
	`replacementId` text NOT NULL,
	`ordinal` integer NOT NULL,
	`docId` text NOT NULL,
	`update` blob NOT NULL,
	PRIMARY KEY(`personId`, `storeId`, `canvasId`, `replacementId`, `ordinal`),
	FOREIGN KEY (`personId`,`storeId`,`canvasId`,`replacementId`) REFERENCES `muse_agent_replacements`(`personId`,`storeId`,`canvasId`,`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `muse_agent_replacements` (
	`personId` text NOT NULL,
	`storeId` text NOT NULL,
	`canvasId` text NOT NULL,
	`id` text NOT NULL,
	`status` text NOT NULL,
	`expectedRows` integer NOT NULL,
	`baseManifest` text NOT NULL,
	`beganAt` integer NOT NULL,
	`expiresAt` integer NOT NULL,
	`committedAt` integer,
	PRIMARY KEY(`personId`, `storeId`, `canvasId`, `id`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `muse_agent_replacement_pending_idx` ON `muse_agent_replacements` (`personId`,`storeId`,`canvasId`) WHERE "muse_agent_replacements"."status" = 'pending';--> statement-breakpoint
CREATE TABLE `muse_agent_wires` (
	`personId` text NOT NULL,
	`storeId` text NOT NULL,
	`canvasId` text NOT NULL,
	`wireId` text NOT NULL,
	`incarnationClient` integer NOT NULL,
	`incarnationClock` integer NOT NULL,
	`changeId` text NOT NULL,
	PRIMARY KEY(`personId`, `storeId`, `canvasId`, `wireId`, `incarnationClient`, `incarnationClock`),
	FOREIGN KEY (`personId`,`storeId`,`canvasId`,`changeId`) REFERENCES `muse_agent_activity`(`personId`,`storeId`,`canvasId`,`id`) ON UPDATE no action ON DELETE no action
);
