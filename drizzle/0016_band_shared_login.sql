CREATE TABLE `bandAccounts` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `loginEmail` varchar(320) NOT NULL,
  `passwordHash` varchar(255) NOT NULL,
  `failedAttempts` int NOT NULL DEFAULT 0,
  `lockedUntil` timestamp NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `bandAccounts_id_pk` PRIMARY KEY (`id`),
  CONSTRAINT `bandAccounts_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `bandAccounts_userId_unique` UNIQUE (`userId`),
  CONSTRAINT `bandAccounts_loginEmail_unique` UNIQUE (`loginEmail`)
);
--> statement-breakpoint
CREATE INDEX `idx_band_accounts_locked_until` ON `bandAccounts` (`lockedUntil`);
--> statement-breakpoint
CREATE TABLE `bandAuthSessions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `bandAccountId` int NOT NULL,
  `tokenHash` varchar(64) NOT NULL,
  `expiresAt` timestamp NOT NULL,
  `revokedAt` timestamp NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `bandAuthSessions_id_pk` PRIMARY KEY (`id`),
  CONSTRAINT `bandAuthSessions_bandAccountId_bandAccounts_id_fk` FOREIGN KEY (`bandAccountId`) REFERENCES `bandAccounts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `bandAuthSessions_tokenHash_unique` UNIQUE (`tokenHash`)
);
--> statement-breakpoint
CREATE INDEX `idx_band_auth_sessions_account` ON `bandAuthSessions` (`bandAccountId`);
--> statement-breakpoint
CREATE INDEX `idx_band_auth_sessions_expiry` ON `bandAuthSessions` (`expiresAt`);
