import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import isToday from 'dayjs/plugin/isToday';
import weekOfYear from 'dayjs/plugin/weekOfYear';
import customParseFormat from 'dayjs/plugin/customParseFormat';

dayjs.extend(relativeTime);
dayjs.extend(isToday);
dayjs.extend(weekOfYear);
dayjs.extend(customParseFormat);

const loaders: Record<string, () => Promise<unknown>> = {
	en: () => import('dayjs/locale/en'),
	nb: () => import('dayjs/locale/nb')
};

/** Load and apply a dayjs locale (falls back to English). */
export async function setDayjsLocale(locale: string): Promise<void> {
	const load = loaders[locale] ?? loaders.en;
	await load();
	dayjs.locale(locale in loaders ? locale : 'en');
}

export { dayjs };
