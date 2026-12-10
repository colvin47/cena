CREATE TABLE `localAuthCredentials` (
  `id` int AUTO_INCREMENT NOT NULL,
  `userId` int NOT NULL,
  `email` varchar(320) NOT NULL,
  `passwordHash` text NOT NULL,
  `emailVerifiedAt` timestamp,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `localAuthCredentials_id` PRIMARY KEY(`id`),
  CONSTRAINT `localAuthCredentials_userId_unique` UNIQUE(`userId`),
  CONSTRAINT `localAuthCredentials_email_unique` UNIQUE(`email`),
  CONSTRAINT `localAuthCredentials_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `localAuthTokens` (
  `id` int AUTO_INCREMENT NOT NULL,
  `userId` int NOT NULL,
  `tokenHash` varchar(64) NOT NULL,
  `kind` enum('email_verification','password_reset','session') NOT NULL,
  `expiresAt` timestamp NOT NULL,
  `usedAt` timestamp,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `localAuthTokens_id` PRIMARY KEY(`id`),
  CONSTRAINT `localAuthTokens_tokenHash_unique` UNIQUE(`tokenHash`),
  CONSTRAINT `localAuthTokens_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `idx_local_auth_tokens_user_kind` ON `localAuthTokens` (`userId`,`kind`);
--> statement-breakpoint
CREATE INDEX `idx_local_auth_tokens_expiry` ON `localAuthTokens` (`expiresAt`);
