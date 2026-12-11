-- Columns on a start-justified row used to fill the row whether or not their
-- `grow` flag was set: the renderer read `column.grow || justify === 'start'`,
-- so the checkbox behind it did nothing there. The renderer now reads `grow`
-- alone, which would collapse those columns to their content width.
--
-- Set the flag on exactly the columns that were filling implicitly, so layouts
-- built under the old rule keep the shape their author saw.
UPDATE `columns`
SET `grow` = 1
WHERE `width` = 0
  AND `grow` = 0
  AND `group_id` IN (SELECT `id` FROM `groups` WHERE `justify` = 'start');
