CREATE TABLE `mobileOAuthTickets` (
	`id` int AUTO_INCREMENT NOT NULL,
	`stateId` varchar(64) NOT NULL,
	`appState` varchar(256) NOT NULL,
	`appStateHash` varchar(64) NOT NULL,
	`redirectUri` varchar(2048) NOT NULL,
	`ticketHash` varchar(64),
	`openId` varchar(64),
	`expiresAt` timestamp NOT NULL,
	`usedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `mobileOAuthTickets_id` PRIMARY KEY(`id`),
	CONSTRAINT `mobileOAuthTickets_stateId_unique` UNIQUE(`stateId`)
);
--> statement-breakpoint
ALTER TABLE `artists` MODIFY COLUMN `profileType` enum('solo','band','mc','producer','dj','collective','label','venue','bar','zine','cultural_space','festival','media','record_store','organizer','other') NOT NULL DEFAULT 'solo';--> statement-breakpoint
ALTER TABLE `tracks` ADD `lyrics` text;--> statement-breakpoint
ALTER TABLE `users` ADD `dateOfBirth` date;--> statement-breakpoint
ALTER TABLE `users` ADD `adultVerifiedAt` timestamp;--> statement-breakpoint
ALTER TABLE `users` ADD `emailVerifiedAt` timestamp;--> statement-breakpoint
CREATE INDEX `idx_mobile_oauth_state` ON `mobileOAuthTickets` (`stateId`);--> statement-breakpoint
CREATE INDEX `idx_mobile_oauth_ticket` ON `mobileOAuthTickets` (`ticketHash`);