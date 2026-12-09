import { ApplicationConfig, inject, LOCALE_ID, provideAppInitializer, provideZoneChangeDetection, isDevMode } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { provideAnimations } from '@angular/platform-browser/animations';
import { provideNativeDateAdapter, MAT_DATE_LOCALE } from '@angular/material/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { FirebaseService } from './service/firebase.service';
import { tokenInterceptor } from './helpers/token.interceptor';
import { errorInterceptor } from './helpers/error.interceptor';
import { provideServiceWorker } from '@angular/service-worker';
import { registerLocaleData } from '@angular/common';
import localeEnGB from '@angular/common/locales/en-GB';
import localeEs from '@angular/common/locales/es';
import { provideTranslateService } from '@ngx-translate/core';
import { provideTranslateHttpLoader } from '@ngx-translate/http-loader';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { KIT_PROVIDERS } from './shell/kit-i18n';

registerLocaleData(localeEnGB);
registerLocaleData(localeEs);

export const appConfig: ApplicationConfig = {
    providers: [
        provideZoneChangeDetection({ eventCoalescing: true }),
        provideRouter(routes),
        provideAnimations(),
        provideHttpClient(withInterceptors([tokenInterceptor, errorInterceptor])),
        provideNativeDateAdapter(),
        { provide: LOCALE_ID, useValue: 'en-GB' },
        { provide: MAT_DATE_LOCALE, useValue: 'en-GB' },
        { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: { appearance: 'outline', subscriptSizing: 'dynamic' } },
        ...KIT_PROVIDERS,
        provideTranslateService({
            fallbackLang: 'en',
            lang: 'en',
            loader: provideTranslateHttpLoader({
                prefix: './assets/i18n/',
                suffix: '.json'
            })
        }),
        provideAppInitializer(() => inject(FirebaseService).loadConfig()),
        provideServiceWorker('ngsw-worker.js', {
            enabled: !isDevMode(),
            registrationStrategy: 'registerWhenStable:30000'
        }),
    ]
};
