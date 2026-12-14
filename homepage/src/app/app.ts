import {Component, HostListener, OnInit, signal} from '@angular/core';
import {TranslateService} from '@ngx-translate/core';
import {NgbModal} from '@ng-bootstrap/ng-bootstrap';
import {LoginComponent} from './authentication/login/login.component';
import {AuthenticationService} from './authentication/authentication.service';
import {Theme, ThemeService} from './shared/theming/theme-service';

@Component({
  selector: 'app-root',
  templateUrl: './app.html',
  standalone: false,
  styleUrl: './app.scss'
})
export class App implements OnInit {
  protected readonly title = signal('homepage');


  public isPopUpOpen: boolean = false;
  private optionsHoverTimer?: NodeJS.Timeout;

  public showMoreOptions: boolean = false;
  public sessionExpireTime: number = 0;

  private _countdownLoop: NodeJS.Timeout | undefined;

  public showScrollTopButton: boolean = false;

  constructor(private translateService: TranslateService,
              private modalService: NgbModal,
              private authService: AuthenticationService,
              private themeService: ThemeService,
  ) {
  }

  public isShowLoginButton: boolean = false;

  ngOnInit(): void {
    // Keep <html lang> in sync (screen readers, hyphenation, translation tools)
    this.translateService.onLangChange.subscribe(({lang}) => document.documentElement.lang = lang);
    if (navigator.language.includes('de')) {
      this.translateService.use('de')
    } else {
      this.translateService.use('en');
    }
    this.authService.logoutEvent.subscribe(() => {
      clearInterval(this._countdownLoop);
      this._countdownLoop = undefined;
    });
    this.authService.loginEvent.subscribe(() => {
      this.startSessionCountdown();
    });
    if(this.authService.isLoggedIn) {
      this.startSessionCountdown();
    }
  }

  /**
   * Start options hover timer.
   */
  onHoverInOptions() {
    this.optionsHoverTimer = setTimeout(() => {
      this.showMoreOptions = true;
    }, 2000);
  }

  /**
   * Cancel options hover timer
   */
  onHoverOutOptions() {
    if (this.optionsHoverTimer && !this.isPopUpOpen) {
      clearTimeout(this.optionsHoverTimer);
      this.showMoreOptions = false;
    }
  }

  /**
   * Get styles url for current theme.
   */
  getStyles() {
    return this.themeService.getThemeUrl();
  }

  /**
   * Notify listeners that the theme stylesheet (and thus its CSS variables) is available.
   */
  onThemeLoaded() {
    this.themeService.notifyThemeLoaded();
  }

  get currentTheme() {
    return this.themeService.currentTheme;
  }

  set currentTheme(value: Theme) {
    this.themeService.changeTheme(value)
  }

  get allThemes(): Theme[] {
    return Object.values(Theme);
  }

  /**
   * Switch between English and German
   */
  public toggleLanguage() {
    this.translateService.use(this.currentLanguage === 'en' ? 'de' : 'en');
  }

  get currentLanguage() {
    return this.translateService.getCurrentLang() ?? this.translateService.getFallbackLang();
  }

  get isLoggedIn() {
    return this.authService.isLoggedIn;
  }

  clickLoginLogoutButton() {
    if (this.isLoggedIn) {
      this.authService.logout();
    } else {
      this.modalService.open(LoginComponent, {
        centered: true,
        size: 'sm'
      });
    }
  }

  startSessionCountdown() {
    // Stop the previous loop, otherwise every login adds another interval running in parallel
    clearInterval(this._countdownLoop);
    this.sessionExpireTime = Math.max(0, this.authService.expireTime - Date.now());
    //loop every second
    this._countdownLoop = setInterval(() => {
      this.sessionExpireTime = Math.max(0, this.authService.expireTime - Date.now());
    }, 1000);

  }

  clickRefresh() {
    this.authService.refreshToken().subscribe();
  }
  showLoginButton() {
    this.isShowLoginButton = true;
  }

  hideLoginButton() {
    this.isShowLoginButton = false;
  }

  /**
   * Update visual state of scroll-top button
   */
  @HostListener('body:scroll', [])
  onWindowScroll() {
    const scrollPosition = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
    this.showScrollTopButton = scrollPosition > window.innerHeight;
  }

  scrollToTop() {
    document.getElementsByTagName("body")[0].scrollTo({ top: 0, behavior: 'smooth' });
  }
}
