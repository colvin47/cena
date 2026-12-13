ALTER TABLE `tracks` MODIFY COLUMN `releaseType` enum('single','ep','album','demo','live','split','compilation') DEFAULT 'single' NOT NULL;
