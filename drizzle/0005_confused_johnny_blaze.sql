ALTER TABLE `artists` ADD `hiddenAt` timestamp;--> statement-breakpoint
ALTER TABLE `events` ADD `hiddenAt` timestamp;--> statement-breakpoint
ALTER TABLE `moderationReports` ADD `action` varchar(40);--> statement-breakpoint
ALTER TABLE `moderationReports` ADD `resolutionNote` text;--> statement-breakpoint
ALTER TABLE `moderationReports` ADD `reviewedBy` int;--> statement-breakpoint
ALTER TABLE `moderationReports` ADD CONSTRAINT `moderationReports_reviewedBy_users_id_fk` FOREIGN KEY (`reviewedBy`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;