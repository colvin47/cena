ALTER TABLE `tracks` MODIFY COLUMN `releaseType` enum('single','ep','album','demo','live','split','compilation') NOT NULL DEFAULT 'single';--> statement-breakpoint
ALTER TABLE `artists` ADD `deletedAt` timestamp;--> statement-breakpoint
ALTER TABLE `tracks` ADD `visibility` enum('public','private') NOT NULL DEFAULT 'public';--> statement-breakpoint
ALTER TABLE `tracks` ADD `releaseDate` timestamp;--> statement-breakpoint
ALTER TABLE `tracks` ADD `bookletPages` text;--> statement-breakpoint
