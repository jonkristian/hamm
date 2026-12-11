CREATE TABLE `cards` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text,
	`group_id` text,
	`component` text NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`config` text DEFAULT '{}' NOT NULL,
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `groups` (
	`id` text PRIMARY KEY NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`label` text,
	`justify` text DEFAULT 'start' NOT NULL,
	`align` text DEFAULT 'center' NOT NULL,
	`gap` text DEFAULT 'lg' NOT NULL,
	`wrap` integer DEFAULT false NOT NULL,
	`grow` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`ha_url` text DEFAULT 'homeassistant.local' NOT NULL,
	`ha_port` integer DEFAULT 8123 NOT NULL,
	`ha_tls` integer DEFAULT false NOT NULL,
	`ha_token` text DEFAULT '' NOT NULL,
	`locale` text DEFAULT 'en' NOT NULL,
	`theme` text DEFAULT '{}' NOT NULL,
	`updated_at` integer NOT NULL
);
