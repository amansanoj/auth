-- Additive migration: 3-tier RBAC (user/admin/superadmin), user suspension fields,
-- platform settings store, and immutable system-wide audit log.
ALTER TABLE `user` ADD `banned` integer DEFAULT 0;--> statement-breakpoint
ALTER TABLE `user` ADD `ban_reason` text;--> statement-breakpoint
ALTER TABLE `user` ADD `ban_expires` integer;--> statement-breakpoint
ALTER TABLE `session` ADD `impersonated_by` text;--> statement-breakpoint
UPDATE `user` SET `role` = 'superadmin' WHERE `role` = 'admin';--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `platform_setting` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_by` text,
	FOREIGN KEY (`updated_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `audit_log` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_id` text,
	`actor_email` text,
	`actor_role` text,
	`action` text NOT NULL,
	`target_type` text NOT NULL,
	`target_id` text,
	`target_label` text,
	`outcome` text DEFAULT 'success' NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`metadata` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `auditLog_actorId_idx` ON `audit_log` (`actor_id`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `auditLog_action_idx` ON `audit_log` (`action`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `auditLog_targetType_idx` ON `audit_log` (`target_type`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `auditLog_createdAt_idx` ON `audit_log` (`created_at`);
