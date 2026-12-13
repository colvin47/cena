ALTER TABLE `users` ADD `municipalityCode` varchar(7);
--> statement-breakpoint
ALTER TABLE `artists` ADD `municipalityCode` varchar(7);
--> statement-breakpoint
ALTER TABLE `tracks` ADD `municipalityCode` varchar(7);
--> statement-breakpoint
ALTER TABLE `events` ADD `municipalityCode` varchar(7);
--> statement-breakpoint
CREATE INDEX `idx_users_municipality_code` ON `users` (`municipalityCode`);
--> statement-breakpoint
CREATE INDEX `idx_artists_municipality_code` ON `artists` (`municipalityCode`);
--> statement-breakpoint
CREATE INDEX `idx_tracks_municipality_code` ON `tracks` (`municipalityCode`);
--> statement-breakpoint
CREATE INDEX `idx_events_municipality_code` ON `events` (`municipalityCode`);
--> statement-breakpoint
CREATE TABLE `listenerProfiles` (
  `userId` int NOT NULL,
  `fullName` varchar(160),
  `phone` varchar(40),
  `municipalityCode` varchar(7),
  `sexGender` varchar(80),
  `interests` text,
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `listenerProfiles_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade,
  CONSTRAINT `listenerProfiles_userId_pk` PRIMARY KEY (`userId`)
);
--> statement-breakpoint
CREATE INDEX `idx_listener_profiles_municipality_code` ON `listenerProfiles` (`municipalityCode`);
