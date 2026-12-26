CREATE TABLE `form_checks` (
	`id` text PRIMARY KEY NOT NULL,
	`exercise_id` text NOT NULL,
	`result` text NOT NULL,
	`images` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`exercise_id`) REFERENCES `exercises`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `form_checks_exercise_idx` ON `form_checks` (`exercise_id`);--> statement-breakpoint
CREATE TABLE `woop_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`woop_id` text NOT NULL,
	`day` text NOT NULL,
	`practiced` integer DEFAULT false NOT NULL,
	`outcome` text,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`woop_id`) REFERENCES `woops`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `woop_logs_woop_day_idx` ON `woop_logs` (`woop_id`,`day`);--> statement-breakpoint
CREATE TABLE `woops` (
	`id` text PRIMARY KEY NOT NULL,
	`wish` text NOT NULL,
	`outcome` text NOT NULL,
	`obstacle` text NOT NULL,
	`when_text` text NOT NULL,
	`then_text` text NOT NULL,
	`reminder_time` text,
	`reminder_notification_id` text,
	`done_at` integer,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
