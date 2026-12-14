import {EventEmitter, Injectable} from '@angular/core';
import {Subject} from 'rxjs';
import {DomSanitizer} from '@angular/platform-browser';

@Injectable({
  providedIn: 'root'
})
export class ThemeService {


  /**
   * Emits when the theme changes.
   */
  public themeChange: EventEmitter<Theme> = new EventEmitter<Theme>();

  /**
   * Emits once the stylesheet of the current theme has finished loading.
   * Use this (not {@link themeChange}) to read theme CSS variables: the stylesheet
   * is loaded asynchronously, so its variables are not available on `themeChange` yet.
   */
  public readonly themeLoaded = new Subject<Theme>();

  currentTheme: Theme = Theme.DEFAULT;


  private readonly THEME_KEY = 'theme';
  private initialized = false;

  constructor(private sanitizer: DomSanitizer) {
    localStorage.getItem(this.THEME_KEY) === Theme.BLUE ? this.changeTheme(Theme.BLUE) : this.changeTheme(Theme.DEFAULT);
  }

  /**
   * Get resource url for current css.
   */
  public getThemeUrl() {
    return this.sanitizer.bypassSecurityTrustResourceUrl(`${this.currentTheme}.css`);
  }

  /**
   * Called by the theme `<link>` element when its stylesheet has loaded.
   */
  public notifyThemeLoaded() {
    this.themeLoaded.next(this.currentTheme);
  }

  /**
   * Change theme.
   * @param theme to change to.
   */
  public changeTheme(theme: Theme) {
    if (theme === this.currentTheme && this.initialized) {
      return;
    }
    this.initialized = true;
    this.currentTheme = theme;
    this.themeChange.emit(theme);
    localStorage.setItem(this.THEME_KEY, theme);
  }


}

/**
 * Available themes.
 */
export enum Theme {
  DEFAULT = 'default',
  BLUE = 'blue'
}
