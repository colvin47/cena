ALTER TABLE `artists`
  ADD `contactEmail` varchar(320),
  ADD `members` text,
  ADD `distributionConsentAt` timestamp,
  ADD `authorshipDeclarationAt` timestamp;
