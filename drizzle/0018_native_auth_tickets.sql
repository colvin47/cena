CREATE TABLE `nativeAuthTickets` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `tokenHash` varchar(64) NOT NULL,
  `expiresAt` timestamp NOT NULL,
  `usedAt` timestamp NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `nativeAuthTickets_tokenHash_unique` (`tokenHash`),
  KEY `idx_native_auth_tickets_user` (`userId`),
  KEY `idx_native_auth_tickets_expiry` (`expiresAt`),
  CONSTRAINT `nativeAuthTickets_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE
);
