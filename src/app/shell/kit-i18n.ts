import { Provider, Signal, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslateService } from '@ngx-translate/core';
import { map, merge, startWith } from 'rxjs';
import { GK_LABELS, GK_LOCALE, KitLabels } from '../kit/locale';
import { AppLanguage, LanguageService } from '../service/language.service';

const LOCALES: Record<AppLanguage, string> = { en: 'en-GB', es: 'es-ES' };

const LABEL_KEYS: Record<keyof KitLabels, string> = {
  empty: 'kit.empty',
  previous: 'kit.previous',
  next: 'kit.next',
  range: 'kit.range',
  menu: 'kit.menu',
  justNow: 'kit.justNow',
  start: 'kit.start',
  end: 'kit.end',
};

function kitLocale(): Signal<string> {
  const language = inject(LanguageService);
  const lang = toSignal(language.current$, { initialValue: language.current });
  return computed(() => LOCALES[lang()]);
}

function kitLabels(): Signal<KitLabels> {
  const translate = inject(TranslateService);
  const changes = merge(translate.onLangChange, translate.onTranslationChange).pipe(
    startWith(null),
    map(() => {
      const out = {} as KitLabels;
      for (const [k, key] of Object.entries(LABEL_KEYS) as [keyof KitLabels, string][]) {
        out[k] = translate.instant(key);
      }
      return out;
    }),
  );
  return toSignal(changes, { requireSync: true });
}

/** KIT_PROVIDERS feed the kit its locale and its few words from the app's language. */
export const KIT_PROVIDERS: Provider[] = [
  { provide: GK_LOCALE, useFactory: kitLocale },
  { provide: GK_LABELS, useFactory: kitLabels },
];
