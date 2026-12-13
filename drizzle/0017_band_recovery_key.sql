ALTER TABLE `bandAccounts` ADD `recoveryKeyHash` varchar(64) NULL;
--> statement-breakpoint
ALTER TABLE `bandAccounts` ADD `recoveryKeyIssuedAt` timestamp NULL;
