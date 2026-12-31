CREATE TABLE `muse_generation_assets` (
	`personId` text NOT NULL,
	`batchId` text NOT NULL,
	`hash` text NOT NULL,
	`role` text NOT NULL,
	PRIMARY KEY(`personId`, `batchId`, `hash`, `role`),
	FOREIGN KEY (`personId`,`batchId`) REFERENCES `muse_generation_batches`(`personId`,`batchId`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`personId`,`hash`) REFERENCES `media_holders`(`personId`,`hash`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `muse_generation_assets_hash_idx` ON `muse_generation_assets` (`personId`,`hash`);--> statement-breakpoint
CREATE TABLE `muse_generation_batches` (
	`batchId` text PRIMARY KEY NOT NULL,
	`personId` text NOT NULL,
	`app` text DEFAULT 'muse' NOT NULL,
	`world` text NOT NULL,
	`protocol` integer NOT NULL,
	`status` text NOT NULL,
	`canvasId` text,
	`nodeId` text,
	`incarnationClient` integer,
	`incarnationClock` integer,
	`kind` text,
	`digest` text,
	`schemaVersion` integer,
	`acceptedStoreId` text,
	`acceptedAt` integer,
	`startedAt` integer,
	`timeZone` text,
	`stopRequestedAt` integer,
	`phase` text,
	`revision` integer DEFAULT 1 NOT NULL,
	`refusalReceipt` text,
	`finalizationReceipt` text,
	FOREIGN KEY (`personId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `muse_generation_batches_personId_batchId_unique` ON `muse_generation_batches` (`personId`,`batchId`);--> statement-breakpoint
CREATE UNIQUE INDEX `muse_generation_batches_personId_world_batchId_unique` ON `muse_generation_batches` (`personId`,`world`,`batchId`);--> statement-breakpoint
CREATE TABLE `muse_generation_commands` (
	`personId` text NOT NULL,
	`commandId` text NOT NULL,
	`batchId` text NOT NULL,
	`runId` text NOT NULL,
	`action` text NOT NULL,
	`reply` text NOT NULL,
	`recordedAt` integer NOT NULL,
	PRIMARY KEY(`personId`, `commandId`),
	FOREIGN KEY (`personId`,`batchId`,`runId`) REFERENCES `muse_generation_runs`(`personId`,`batchId`,`runId`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `muse_generation_runs` (
	`runId` text PRIMARY KEY NOT NULL,
	`batchId` text NOT NULL,
	`personId` text NOT NULL,
	`launchIndex` integer NOT NULL,
	`kind` text,
	`submission` text,
	`recipeVersion` integer,
	`recipe` text,
	`acceptedProvenance` text,
	`outputDecoder` text,
	`mock` integer,
	`providerJobId` text,
	`dispatchedAt` integer,
	`bootToken` text,
	`finishedAt` integer,
	`execution` text NOT NULL,
	`output` text DEFAULT 'pending' NOT NULL,
	`delivery` text DEFAULT 'pending' NOT NULL,
	`result` text,
	`deliveryReceipt` text,
	`diagnostic` text,
	`recoveryDiagnostic` text,
	`noticeDismissedAt` integer,
	FOREIGN KEY (`personId`,`batchId`) REFERENCES `muse_generation_batches`(`personId`,`batchId`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `muse_generation_runs_owner_idx` ON `muse_generation_runs` (`personId`,`runId`);--> statement-breakpoint
CREATE UNIQUE INDEX `muse_generation_runs_batchId_launchIndex_unique` ON `muse_generation_runs` (`batchId`,`launchIndex`);--> statement-breakpoint
CREATE UNIQUE INDEX `muse_generation_runs_personId_batchId_runId_unique` ON `muse_generation_runs` (`personId`,`batchId`,`runId`);--> statement-breakpoint
CREATE TABLE `muse_generation_targets` (
	`personId` text NOT NULL,
	`world` text NOT NULL,
	`canvasId` text NOT NULL,
	`nodeId` text NOT NULL,
	`incarnationClient` integer NOT NULL,
	`incarnationClock` integer NOT NULL,
	`activeBatchId` text,
	PRIMARY KEY(`personId`, `world`, `canvasId`, `nodeId`, `incarnationClient`, `incarnationClock`),
	FOREIGN KEY (`personId`,`world`,`activeBatchId`) REFERENCES `muse_generation_batches`(`personId`,`world`,`batchId`) ON UPDATE no action ON DELETE no action
);
