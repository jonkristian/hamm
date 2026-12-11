/**
 * Normalize an icon name to Iconify's "prefix:name" form. Legacy configs use
 * "mdi-door"; Iconify wants "mdi:door". Names already containing ":" pass through.
 */
export function icon(name: string | undefined | null): string {
	if (!name) return '';
	if (name.includes(':')) return name;
	const i = name.indexOf('-');
	return i === -1 ? name : `${name.slice(0, i)}:${name.slice(i + 1)}`;
}
