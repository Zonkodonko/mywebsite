import {inject, NgModule, provideEnvironmentInitializer} from '@angular/core';
import {BrowserModule} from '@angular/platform-browser';

import {AppRoutingModule} from './app-routing-module';
import {App} from './app';
import {NgbModule} from '@ng-bootstrap/ng-bootstrap';
import {provideTranslateService, TranslatePipe} from '@ngx-translate/core';
import {provideTranslateHttpLoader} from '@ngx-translate/http-loader';
import {HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi} from '@angular/common/http';
import {DatePipe, registerLocaleData} from '@angular/common';
import {UnauthorizedHandlerInterceptor} from './shared/http-interceptors/unauthorized-handler-interceptor';
import {FormsModule} from '@angular/forms';
import localeDe from '@angular/common/locales/de';
import localeDeExtra from '@angular/common/locales/extra/de';
import {ThemeByRouteInterception} from './shared/theming/theme-by-route-interception';
import {BlobBackground} from './shared/blob-background/blob-background';
import {ResumeModule} from './resume/resume-module';
import {BlogModule} from './blog/blog-module';
import {AuthenticationModule} from './authentication/authentication-module';

registerLocaleData(localeDe, 'de', localeDeExtra);

@NgModule({
  declarations: [
    App,
    BlobBackground
  ],
  imports: [
    BrowserModule,
    AppRoutingModule,
    NgbModule,
    FormsModule,
    TranslatePipe,
    ResumeModule,
    BlogModule,
    AuthenticationModule
  ],
  providers: [
    DatePipe,
    provideHttpClient(withInterceptorsFromDi()),
    {provide: HTTP_INTERCEPTORS, useClass: UnauthorizedHandlerInterceptor, multi: true},
    provideTranslateService({
      lang: 'en',
      fallbackLang: 'en',
      loader: provideTranslateHttpLoader()
    }),
    provideEnvironmentInitializer(() => {
      inject(ThemeByRouteInterception);
    })
  ],
  bootstrap: [App]
})
export class AppModule {
  constructor() {
  }
}
