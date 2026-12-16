import {AfterViewInit, Component, ElementRef, inject, NgZone, OnDestroy, OnInit, ViewChild} from '@angular/core';
import {de, en} from '../resources/resume';
import {ViewportScroller} from '@angular/common';
import {TranslateService} from '@ngx-translate/core';
import {ResumeData} from '../data/ResumeData';
import {ResumeApiService} from '../services/resume-api-service';
import {Subscription} from 'rxjs';

/** Time (ms) without scroll events after which scrolling counts as finished. */
const SCROLL_IDLE_MS = 200;

/**
 * Share of the viewport height the hero must still cover for the user to count
 * as being in the hero section.
 */
const HERO_VISIBLE_SHARE = 0.9;

@Component({
  selector: 'app-resume',
  standalone: false,
  templateUrl: './resume-component.html',
  styleUrl: './resume-component.scss'
})
export class ResumeComponent implements OnInit, AfterViewInit, OnDestroy {

  public resume!: ResumeData;

  private languageSubscription!: Subscription;

  @ViewChild('resumeContainer')
  private resumeContainer!: ElementRef<HTMLElement>;

  @ViewChild('scrollHint')
  private scrollHint!: ElementRef<HTMLElement>;

  private readonly zone = inject(NgZone);
  private scrollIdleTimer = 0;
  private removeScrollListener?: () => void;

  constructor(public viewportScroller: ViewportScroller,
              private translate: TranslateService,
              private resumeService: ResumeApiService) {
  }

  ngOnInit(): void {
    this.languageSubscription = this.translate.onLangChange.subscribe((l) => {
      this.fetchResume();
    })
    this.fetchResume();
  }

  ngAfterViewInit(): void {
    // The page scrolls on <body>. Runs outside the Angular zone, because the class
    // is toggled directly on the element and needs no change detection.
    this.zone.runOutsideAngular(() => {
      const onScroll = () => this.updateScrollHint();
      document.body.addEventListener('scroll', onScroll, {passive: true});
      this.removeScrollListener = () => document.body.removeEventListener('scroll', onScroll);
      // The page may be restored at a scroll position below the hero
      this.updateScrollHint(false);
    });
  }

  ngOnDestroy(): void {
    this.languageSubscription.unsubscribe();
    this.removeScrollListener?.();
    clearTimeout(this.scrollIdleTimer);
  }

  /**
   * Updates the visibility of the scroll hint.
   *
   * The hint is only shown while the user is in the hero section, that is while the
   * hero still covers {@link HERO_VISIBLE_SHARE} of the viewport. In addition it is
   * hidden while the page is being scrolled and shown again once no scroll event
   * arrived for {@link SCROLL_IDLE_MS}.
   *
   * @param scrolling whether the call was triggered by a scroll event
   */
  private updateScrollHint(scrolling = true) {
    const hint = this.scrollHint?.nativeElement;
    const hero = hint?.parentElement;
    if (!hint || !hero) {
      return;
    }
    const inHero = hero.getBoundingClientRect().bottom >= window.innerHeight * HERO_VISIBLE_SHARE;
    hint.classList.toggle('is-outside-hero', !inHero);
    if (!scrolling) {
      return;
    }
    hint.classList.add('is-scrolling');
    clearTimeout(this.scrollIdleTimer);
    this.scrollIdleTimer = window.setTimeout(() => hint.classList.remove('is-scrolling'), SCROLL_IDLE_MS);
  }

  private fetchResume() {
    const lang = this.translate.getCurrentLang();
    this.resume = lang === 'de' ? de : en;
    this.fetchSkills();
    this.fetchAboutMe(lang);
  }

  /**
   * Replaces the local skills with the ones saved in backend, if there are any.
   * The local skills stay as a fallback while backend has none or cannot be reached.
   */
  private fetchSkills() {
    this.resumeService.fetchSkillset().subscribe({
      next: skills => {
        if (skills.length > 0) {
          this.resume = {...this.resume, skills};
        }
      },
      error: () => {
        // Keep the local skills
      }
    });
  }

  /**
   * Replaces the local about me text with the one saved in backend, if there is one.
   * The local text stays as a fallback while backend has none or cannot be reached.
   *
   * @param lang language to fetch the text for
   */
  private fetchAboutMe(lang: string) {
    this.resumeService.fetchAboutMe(lang).subscribe({
      next: aboutMe => {
        // Ignore a late response after the language was switched again
        if (aboutMe.trim() && lang === this.translate.getCurrentLang()) {
          this.resume = {...this.resume, aboutMe};
        }
      },
      error: () => {
        // Keep the local text
      }
    });
  }

  get lang() {
    return this.translate.getCurrentLang();
  }

  /**
   * Scroll viewport to element with id
   * @param id of element
   */
  public scrollTo(id: string) {
    document.getElementById(id)?.scrollIntoView({behavior: 'smooth', block: 'start'});
  }
}
