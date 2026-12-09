CREATE TABLE `eventTicketLots` (
	`id` int AUTO_INCREMENT NOT NULL,
	`eventId` int NOT NULL,
	`name` varchar(160) NOT NULL,
	`price` decimal(10,2) NOT NULL DEFAULT '0.00',
	`quantityAvailable` int NOT NULL DEFAULT 0,
	`pixKey` varchar(255),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `eventTicketLots_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `merchandiseItems` (
	`id` int AUTO_INCREMENT NOT NULL,
	`artistId` int NOT NULL,
	`title` varchar(180) NOT NULL,
	`description` text,
	`price` decimal(10,2) NOT NULL DEFAULT '0.00',
	`stock` int NOT NULL DEFAULT 0,
	`externalUrl` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `merchandiseItems_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `eventTicketLots` ADD CONSTRAINT `eventTicketLots_eventId_events_id_fk` FOREIGN KEY (`eventId`) REFERENCES `events`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `merchandiseItems` ADD CONSTRAINT `merchandiseItems_artistId_artists_id_fk` FOREIGN KEY (`artistId`) REFERENCES `artists`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_event_ticket_lots_event` ON `eventTicketLots` (`eventId`);--> statement-breakpoint
CREATE INDEX `idx_merchandise_items_artist` ON `merchandiseItems` (`artistId`);