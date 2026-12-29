import { ApplicationConfig, provideZoneChangeDetection } from "@angular/core";
import { provideRouter, withInMemoryScrolling } from "@angular/router";
import { provideAuth0 } from "@auth0/auth0-angular";
import { initializeApp, provideFirebaseApp } from '@angular/fire/app';
import { getFirestore, provideFirestore } from '@angular/fire/firestore';
import { routes } from "./app.routes";
import { HttpClient, provideHttpClient } from "@angular/common/http";
import { TranslateLoader, provideTranslateService } from "@ngx-translate/core";
import { TranslateHttpLoader } from "@ngx-translate/http-loader";
import { environment } from "../environments/environment";

const httpLoaderFactory: (http: HttpClient) => TranslateHttpLoader = (http: HttpClient) =>
    new TranslateHttpLoader(http, "./i18n/", ".json");

export const appConfig: ApplicationConfig = {
    providers: [
        provideZoneChangeDetection({ eventCoalescing: true }),
        provideRouter(
            routes,
            withInMemoryScrolling({
                scrollPositionRestoration: 'enabled', // This makes the page scroll to top on navigation
                anchorScrolling: 'enabled' // Optional: enables anchor scrolling
            })
        ),
        provideHttpClient(),
        provideTranslateService({
            loader: {
                provide: TranslateLoader,
                useFactory: httpLoaderFactory,
                deps: [HttpClient]
            }
        }),
        provideAuth0({
            domain: ((environment as any).auth0 && (environment as any).auth0.domain) || 'dev-tenant.us.auth0.com',
            clientId: ((environment as any).auth0 && (environment as any).auth0.clientId) || 'YOUR_DEV_AUTH0_CLIENT_ID',
            authorizationParams: {
                redirect_uri: window.location.origin
            },
        }),
        provideFirebaseApp(() => initializeApp({
            apiKey: ((environment as any).firebase && (environment as any).firebase.apiKey) || 'test-firebase-api-key',
            authDomain: ((environment as any).firebase && (environment as any).firebase.authDomain) || 'test-project.firebaseapp.com',
            projectId: ((environment as any).firebase && (environment as any).firebase.projectId) || 'test-project',
            storageBucket: ((environment as any).firebase && (environment as any).firebase.storageBucket) || 'test-project.appspot.com',
            messagingSenderId: ((environment as any).firebase && (environment as any).firebase.messagingSenderId) || '000000000000',
            appId: ((environment as any).firebase && (environment as any).firebase.appId) || '1:000000000000:web:test'
        })),
        provideFirestore(() => getFirestore())
    ],
};