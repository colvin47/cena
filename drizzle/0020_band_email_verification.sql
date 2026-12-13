ALTER TABLE `bandAccounts` ADD COLUMN `emailVerifiedAt` timestamp NULL;
--> statement-breakpoint
CREATE TABLE `bandEmailVerifications` (
  `id` int AUTO_INCREMENT NOT NULL,
  `bandAccountId` int NOT NULL,
  `tokenHash` varchar(64) NOT NULL,
  `expiresAt` timestamp NOT NULL,
  `usedAt` timestamp NULL,
  `requestedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `bandEmailVerifications_id` PRIMARY KEY(`id`),
  CONSTRAINT `bandEmailVerifications_tokenHash_unique` UNIQUE(`tokenHash`),
  CONSTRAINT `bandEmailVerifications_account_fk` FOREIGN KEY (`bandAccountId`) REFERENCES `bandAccounts`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `idx_band_email_verifications_account` ON `bandEmailVerifications` (`bandAccountId`);
--> statement-breakpoint
CREATE INDEX `idx_band_email_verifications_expiry` ON `bandEmailVerifications` (`expiresAt`);
