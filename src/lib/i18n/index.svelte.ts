import { translations, type Locale } from './translations';

type Vars = Record<string, string | number>;

/**
 * Tiny reactive i18n. Reading `t(...)` in a component tracks `locale`, so
 * changing the locale re-renders translated strings automatically.
 */
class I18n {
	locale = $state<Locale>('en');

	setLocale(locale: string) {
		if (locale in translations) this.locale = locale as Locale;
	}

	t = (key: string, vars: Vars = {}): string => {
		const en = translations.en as Record<string, string>;
		const table = (translations[this.locale] ?? translations.en) as Record<string, string>;
		let text = table[key] ?? en[key] ?? key;
		for (const k in vars) text = text.replaceAll(`{{${k}}}`, String(vars[k]));
		return text;
	};
}

export const i18n = new I18n();
export const t = i18n.t;
