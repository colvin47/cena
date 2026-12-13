CREATE TABLE `circulationRoutes` (
  `id` int AUTO_INCREMENT NOT NULL,
  `ownerId` int NOT NULL,
  `name` varchar(160) NOT NULL,
  `city` varchar(120) NOT NULL,
  `description` text NULL,
  `visibility` enum('public','private') NOT NULL DEFAULT 'public',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `circulationRoutes_id` PRIMARY KEY(`id`),
  CONSTRAINT `circulationRoutes_owner_fk` FOREIGN KEY (`ownerId`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `idx_circulation_routes_owner` ON `circulationRoutes` (`ownerId`);
--> statement-breakpoint
CREATE INDEX `idx_circulation_routes_city` ON `circulationRoutes` (`city`);
--> statement-breakpoint
CREATE TABLE `circulationStops` (
  `id` int AUTO_INCREMENT NOT NULL,
  `routeId` int NOT NULL,
  `name` varchar(180) NOT NULL,
  `kind` enum('venue','collective','label','media','festival','playlist') NOT NULL,
  `url` text NULL,
  `position` int NOT NULL DEFAULT 0,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `circulationStops_id` PRIMARY KEY(`id`),
  CONSTRAINT `circulationStops_route_fk` FOREIGN KEY (`routeId`) REFERENCES `circulationRoutes`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `idx_circulation_stops_route_position` ON `circulationStops` (`routeId`,`position`);
