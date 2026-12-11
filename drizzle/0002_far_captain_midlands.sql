CREATE TABLE `columns` (
	`id` text PRIMARY KEY NOT NULL,
	`group_id` text,
	`position` integer DEFAULT 0 NOT NULL,
	`align` text DEFAULT 'stretch' NOT NULL,
	`gap` text DEFAULT 'md' NOT NULL,
	`width` integer DEFAULT 0 NOT NULL,
	`grow` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `layouts` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text DEFAULT 'Layout' NOT NULL,
	`position` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE `groups` ADD `layout_id` text REFERENCES layouts(id);
--> statement-breakpoint
ALTER TABLE `settings` ADD `active_layout_id` text;
--> statement-breakpoint
ALTER TABLE `cards` ADD `column_id` text REFERENCES columns(id);
--> statement-breakpoint
-- Seed one Default layout and attach all existing rows to it.
INSERT INTO layouts (id, name, position) VALUES ('default-layout', 'Default', 0);
--> statement-breakpoint
UPDATE groups SET layout_id = 'default-layout';
--> statement-breakpoint
UPDATE settings SET active_layout_id = 'default-layout' WHERE id = 1;
--> statement-breakpoint
-- Wrap each existing card in its own column (inherits the card's group and its
-- old position as the column's position); the card then sits alone at position 0.
INSERT INTO columns (id, group_id, position, align, gap, width, grow)
  SELECT lower(hex(randomblob(16))), group_id, position, 'stretch', 'md', 0, 0 FROM cards;
--> statement-breakpoint
UPDATE cards SET column_id = (
  SELECT c.id FROM columns c WHERE c.group_id = cards.group_id AND c.position = cards.position
), position = 0;
--> statement-breakpoint
-- `cards.group_id` was declared with a table-level FOREIGN KEY constraint
-- (see 0000_friendly_meltdown.sql), and SQLite refuses a plain DROP COLUMN
-- for a column named in a table-level FK clause ("unknown column ... in
-- foreign key definition"). Rebuild the table instead, now that column_id
-- is fully populated above.
PRAGMA foreign_keys=OFF;
--> statement-breakpoint
CREATE TABLE `__new_cards` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text,
	`column_id` text,
	`component` text NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`config` text DEFAULT '{}' NOT NULL,
	FOREIGN KEY (`column_id`) REFERENCES `columns`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_cards`("id", "key", "column_id", "component", "position", "enabled", "config") SELECT "id", "key", "column_id", "component", "position", "enabled", "config" FROM `cards`;
--> statement-breakpoint
DROP TABLE `cards`;
--> statement-breakpoint
ALTER TABLE `__new_cards` RENAME TO `cards`;
--> statement-breakpoint
PRAGMA foreign_keys=ON;
