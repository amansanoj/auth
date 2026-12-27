-- Role hierarchy migration: superadmin -> admin, legacy admin -> manager.
-- Order matters: demote legacy secondary admins first, then promote superadmins.
UPDATE `user` SET `role` = 'manager' WHERE `role` = 'admin';--> statement-breakpoint
UPDATE `user` SET `role` = 'admin' WHERE `role` = 'superadmin';--> statement-breakpoint
UPDATE `invitation` SET `role` = 'manager' WHERE `role` = 'admin';--> statement-breakpoint
UPDATE `invitation` SET `role` = 'admin' WHERE `role` = 'superadmin';
