import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  NgZone,
  PLATFORM_ID,
  ViewChild
} from '@angular/core';
import {isPlatformBrowser} from '@angular/common';
import {NavigationEnd, Router} from '@angular/router';
import {filter} from 'rxjs';
import {Theme, ThemeService} from '../theming/theme-service';

type Rgb = [number, number, number];

/**
 * Blob background component.
 */
interface Blob {
  /** Base position as a fraction of width/height (0..1) */
  x: number;
  y: number;
  /** Radius as a fraction of the larger viewport edge */
  r: number;
  /** Orbit radius (fraction) and speed */
  orbitX: number;
  orbitY: number;
  speed: number;
  phase: number;
  /** Index into the color palette */
  color: number;
  /** Wobble parameters per harmonic */
  wobble: { amp: number, freq: number, speed: number, phase: number }[];
}

/**
 * CSS custom properties the palette is read from. They are defined per theme
 * in `src/themes/*.scss` (`$blob-color-1` … `$blob-color-3`).
 */
const PALETTE_CSS_VARIABLES = ['--blob-color-1', '--blob-color-2', '--blob-color-3'];

/** CSS custom property holding the size factor of all blobs (theme variable `$blob-scale`). */
const SCALE_CSS_VARIABLE = '--blob-scale';

/** Used until the theme stylesheet has loaded, or if it defines no valid scale. */
const FALLBACK_SCALE = 0.9;

/** CSS custom property holding the number of blobs (theme variable `$blob-count`). */
const BLOB_COUNT_CSS_VARIABLE = '--blob-count';

/** Used until the theme stylesheet has loaded, or if it defines no valid count. */
const FALLBACK_BLOB_COUNT = 5;

/** CSS custom property holding the animation speed factor (theme variable `$blob-speed`). */
const SPEED_CSS_VARIABLE = '--blob-speed';

/** Used until the theme stylesheet has loaded, or if it defines no valid speed. */
const FALLBACK_SPEED = 1;

/**
 * Longest time step (ms) applied in a single frame. Prevents a jump when the
 * tab becomes visible again after `requestAnimationFrame` was paused.
 */
const MAX_FRAME_STEP_MS = 100;

/** Upper limit for the blob count, to keep rendering cheap. */
const MAX_BLOB_COUNT = 12;

/**
 * Hand-tuned positions, sizes and colors for the first blobs.
 * Blobs beyond this list are placed by {@link BlobBackground.createBlobs}.
 */
const BASE_LAYOUT: Pick<Blob, 'x' | 'y' | 'r' | 'color'>[] = [
  {x: 0.18, y: 0.22, r: 0.34, color: 0},
  {x: 0.82, y: 0.30, r: 0.30, color: 1},
  {x: 0.55, y: 0.85, r: 0.36, color: 2},
  {x: 0.12, y: 0.80, r: 0.24, color: 1},
  {x: 0.68, y: 0.55, r: 0.22, color: 0},
];

/**
 * Used until the theme stylesheet has loaded, or if it defines no blob colors.
 * Matches the default theme.
 */
const FALLBACK_PALETTE: Rgb[] = [
  [88, 44, 196],   // violet
  [40, 52, 170],   // indigo
  [14, 104, 116],  // muted petrol
];

/** Canvas resolution factor. Small = cheap; upscaling acts like additional blur. */
const RENDER_SCALE = 0.2;
const TARGET_FPS = 30;
const POINTS_PER_BLOB = 8;
const COLOR_FADE_MS = 1500;

/**
 * Time (ms) without further `resize` events after which resizing counts as
 * finished and the render loop resumes.
 */
const RESIZE_SETTLE_MS = 150;

/**
 * Animated background made of large, wobbling, blurred color blobs.
 * Fixed behind all content.
 */
@Component({
  selector: 'app-blob-background',
  standalone: false,
  template: `
    <canvas #canvas aria-hidden="true"></canvas>
    <div class="vignette"></div>
    <div class="grain"></div>
  `,
  styleUrl: './blob-background.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BlobBackground implements AfterViewInit {

  @ViewChild('canvas', {static: true})
  private canvasRef!: ElementRef<HTMLCanvasElement>;

  private readonly zone = inject(NgZone);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly themeService = inject(ThemeService);
  private readonly router = inject(Router);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private ctx!: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private frameHandle = 0;
  private lastFrame = 0;
  private resizeTimer = 0;
  private supportsCtxFilter = false;
  private reducedMotion = false;
  /** Whether the background is shown; see {@link isEnabledForPage}. */
  private enabled = true;

  private blobs: Blob[] = [];
  private scale = FALLBACK_SCALE;
  private speed = FALLBACK_SPEED;
  /** Animation clock in ms; advances by real elapsed time multiplied by {@link speed}. */
  private animationTime = 0;
  private currentColors: Rgb[] = FALLBACK_PALETTE.map(c => [...c] as Rgb);
  private fromColors: Rgb[] = this.currentColors;
  private toColors: Rgb[] = this.currentColors;
  private colorFadeStart = 0;

  ngAfterViewInit(): void {
    if (!this.isBrowser) {
      return;
    }
    const ctx = this.canvasRef.nativeElement.getContext('2d', {alpha: true});
    if (!ctx) {
      return;
    }
    this.ctx = ctx;
    this.supportsCtxFilter = typeof ctx.filter === 'string';
    if (!this.supportsCtxFilter) {
      // Fallback (e.g. older Safari versions): blur the canvas via CSS
      this.canvasRef.nativeElement.classList.add('css-blur');
    }

    // If the theme stylesheet is already applied, start with its colors right away
    this.currentColors = this.readPaletteFromCss() ?? FALLBACK_PALETTE.map(c => [...c] as Rgb);
    this.fromColors = this.toColors = this.currentColors;
    this.scale = this.readScaleFromCss() ?? FALLBACK_SCALE;
    this.speed = this.readSpeedFromCss() ?? FALLBACK_SPEED;
    this.blobs = this.createBlobs(this.readBlobCountFromCss() ?? FALLBACK_BLOB_COUNT);
    this.setEnabled(this.isEnabledForPage());

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion = motionQuery.matches;

    const themeSub = this.themeService.themeLoaded.subscribe(() => {
      this.scale = this.readScaleFromCss() ?? FALLBACK_SCALE;
      this.speed = this.readSpeedFromCss() ?? FALLBACK_SPEED;
      const count = this.readBlobCountFromCss() ?? FALLBACK_BLOB_COUNT;
      if (count !== this.blobs.length) {
        this.blobs = this.createBlobs(count);
      }
      const palette = this.readPaletteFromCss();
      if (palette) {
        this.fadeToPalette(palette);
      }
      this.updateEnabled();
    });
    // The theme may already be blue when navigating to or away from the blog
    const routeSub = this.router.events
      .pipe(filter(e => e instanceof NavigationEnd))
      .subscribe(() => this.updateEnabled());

    this.zone.runOutsideAngular(() => {
      const onResize = () => this.onResize();
      const onMotionChange = (e: MediaQueryListEvent) => {
        this.reducedMotion = e.matches;
        this.start();
      };
      window.addEventListener('resize', onResize, {passive: true});
      motionQuery.addEventListener('change', onMotionChange);

      this.resize();
      this.start();

      this.destroyRef.onDestroy(() => {
        cancelAnimationFrame(this.frameHandle);
        clearTimeout(this.resizeTimer);
        window.removeEventListener('resize', onResize);
        motionQuery.removeEventListener('change', onMotionChange);
        themeSub.unsubscribe();
        routeSub.unsubscribe();
      });
    });
  }

  /**
   * Starts (or restarts) the render loop.
   *
   * Cancels any running loop first, so calling it repeatedly never stacks loops.
   * With reduced motion enabled it draws a single static frame instead of animating.
   * The loop runs on `requestAnimationFrame` (which pauses automatically in hidden tabs)
   * and skips frames to stay at {@link TARGET_FPS}. The blobs are driven by
   * {@link animationTime}, which advances by the elapsed time scaled with {@link speed}.
   *
   * Must be called outside the Angular zone, otherwise every frame would trigger
   * change detection for the whole app.
   */
  private start() {
    cancelAnimationFrame(this.frameHandle);
    if (!this.enabled) {
      return;
    }
    if (this.reducedMotion) {
      this.draw(20_000);
      return;
    }
    this.lastFrame = 0;
    const loop = (now: number) => {
      this.frameHandle = requestAnimationFrame(loop);
      if (now - this.lastFrame < 1000 / TARGET_FPS) {
        return;
      }
      // Advance our own clock instead of using `now` directly, so a speed change
      // only affects the following frames and does not make the blobs jump
      const elapsed = this.lastFrame === 0 ? 0 : Math.min(now - this.lastFrame, MAX_FRAME_STEP_MS);
      this.lastFrame = now;
      this.animationTime += elapsed * this.speed;
      this.draw(this.animationTime);
    };
    this.frameHandle = requestAnimationFrame(loop);
  }

  /**
   * Handles a window `resize` event.
   *
   * Pauses the render loop (and with it the animation clock) while the window is
   * being resized, so the canvas only shows the frame redrawn by {@link resize}
   * instead of competing with the loop. Once no further event arrived for
   * {@link RESIZE_SETTLE_MS}, the loop resumes where the animation stopped.
   */
  private onResize() {
    if (!this.enabled) {
      return;
    }
    cancelAnimationFrame(this.frameHandle);
    this.resize();
    clearTimeout(this.resizeTimer);
    this.resizeTimer = window.setTimeout(() => this.start(), RESIZE_SETTLE_MS);
  }

  /**
   * Adapts the canvas to the current viewport size.
   *
   * The backing store is only {@link RENDER_SCALE} of the CSS size; the browser
   * upscales it to full screen, which is cheap and adds extra softness.
   * Setting `canvas.width`/`height` clears the canvas, so the current frame is
   * redrawn immediately; otherwise the empty canvas would be visible until the
   * next scheduled frame, which shows up as flickering. Does nothing if the
   * backing store size did not change.
   */
  private resize() {
    const canvas = this.canvasRef.nativeElement;
    const width = Math.max(1, Math.round(window.innerWidth * RENDER_SCALE));
    const height = Math.max(1, Math.round(window.innerHeight * RENDER_SCALE));
    if (width === this.width && height === this.height) {
      return;
    }
    this.width = canvas.width = width;
    this.height = canvas.height = height;
    this.draw(this.reducedMotion ? 20_000 : this.animationTime);
  }

  /**
   * Creates the blob definitions.
   *
   * Uses a fixed layout instead of random values so every page load shows the same
   * balanced composition: the first blobs come from {@link BASE_LAYOUT}, any further
   * blobs are spread evenly over the screen with a low-discrepancy (R2) sequence.
   * Orbit, speed and wobble are derived from the blob index, so no two blobs move in sync.
   *
   * @param count number of blobs to create
   * @returns the blobs to render, in drawing order
   */
  private createBlobs(count: number): Blob[] {
    const layout = Array.from({length: count}, (_, i) => {
      if (i < BASE_LAYOUT.length) {
        return BASE_LAYOUT[i];
      }
      // R2 sequence: deterministic, evenly distributed points without clustering
      const n = i - BASE_LAYOUT.length + 1;
      const fract = (v: number) => v - Math.floor(v);
      return {
        x: 0.1 + 0.8 * fract(0.5 + n * 0.7548776662),
        y: 0.1 + 0.8 * fract(0.5 + n * 0.5698402910),
        r: 0.2 + 0.12 * fract(n * 0.618034),
        color: i % PALETTE_CSS_VARIABLES.length,
      };
    });
    return layout.map((l, i) => ({
      ...l,
      // Small, slow drift around the base position: 5-9 % of the viewport,
      // one round takes about 35 s (first blob) to 90 s (twelfth blob) at speed 1
      orbitX: 0.05 + 0.02 * (i % 3),
      orbitY: 0.04 + 0.015 * ((i + 1) % 3),
      speed: 0.00018 - 0.00001 * i,
      phase: i * 1.7,
      wobble: [
        {amp: 0.10, freq: 2, speed: 0.00035 + i * 0.00003, phase: i},
        {amp: 0.06, freq: 3, speed: -0.00025 - i * 0.00002, phase: i * 2.3},
        {amp: 0.035, freq: 5, speed: 0.0005, phase: i * 0.7},
      ],
    }));
  }

  /**
   * Reads the palette from the theme's CSS variables ({@link PALETTE_CSS_VARIABLES}).
   *
   * Any valid CSS color is accepted (hex, `rgb()`, named colors, …). Missing or
   * invalid entries are skipped; if fewer than three colors remain, they are
   * repeated so every blob still gets a color.
   *
   * @returns the palette with exactly three entries, or `undefined` if no valid
   *          color is defined (e.g. the stylesheet has not loaded yet)
   */
  private readPaletteFromCss(): Rgb[] | undefined {
    const style = getComputedStyle(document.documentElement);
    const colors = PALETTE_CSS_VARIABLES
      .map(name => this.parseColor(style.getPropertyValue(name)))
      .filter((c): c is Rgb => c !== undefined);
    if (colors.length === 0) {
      return undefined;
    }
    return PALETTE_CSS_VARIABLES.map((_, i) => colors[i % colors.length]);
  }

  /**
   * Decides whether the background is shown on the current page.
   *
   * The blog with the blue theme shows a plain white page so articles are easy
   * to read; everywhere else, and with any other theme, the blobs are drawn.
   *
   * @returns `false` on `/blog/*` with the blue theme, `true` otherwise
   */
  private isEnabledForPage(): boolean {
    const onBlog = this.router.url === '/blog' || this.router.url.startsWith('/blog/');
    return !(onBlog && this.themeService.currentTheme === Theme.BLUE);
  }

  /**
   * Re-evaluates {@link isEnabledForPage} and shows or hides the background,
   * stopping or restarting the render loop accordingly.
   */
  private updateEnabled() {
    const enabled = this.isEnabledForPage();
    if (enabled === this.enabled) {
      return;
    }
    this.setEnabled(enabled);
    this.zone.runOutsideAngular(() => this.start());
  }

  /**
   * Shows or hides the whole background (canvas, vignette and grain).
   *
   * Hiding only sets a class on the host element; the caller stops or restarts
   * the render loop via {@link start}, which does nothing while disabled.
   * The canvas size is refreshed when showing it again, because resize events
   * are ignored while the background is hidden.
   *
   * @param enabled whether the background is shown
   */
  private setEnabled(enabled: boolean) {
    this.enabled = enabled;
    this.host.nativeElement.classList.toggle('is-disabled', !enabled);
    if (enabled) {
      this.resize();
    }
  }

  /**
   * Reads the blob size factor from {@link SCALE_CSS_VARIABLE}.
   *
   * @returns the scale as a positive number, or `undefined` if the variable is
   *          missing or not a valid positive number
   */
  private readScaleFromCss(): number | undefined {
    const raw = getComputedStyle(document.documentElement).getPropertyValue(SCALE_CSS_VARIABLE).trim();
    const value = parseFloat(raw);
    return Number.isFinite(value) && value > 0 ? value : undefined;
  }

  /**
   * Reads the animation speed factor from {@link SPEED_CSS_VARIABLE}.
   *
   * `1` is the normal speed, `0` freezes the animation.
   *
   * @returns the speed as a non-negative number, or `undefined` if the variable is
   *          missing or not a valid non-negative number
   */
  private readSpeedFromCss(): number | undefined {
    const raw = getComputedStyle(document.documentElement).getPropertyValue(SPEED_CSS_VARIABLE).trim();
    const value = parseFloat(raw);
    return Number.isFinite(value) && value >= 0 ? value : undefined;
  }

  /**
   * Reads the number of blobs from {@link BLOB_COUNT_CSS_VARIABLE}.
   *
   * Decimal values are rounded; the result is clamped to `1..MAX_BLOB_COUNT`.
   *
   * @returns the blob count, or `undefined` if the variable is missing or not a number
   */
  private readBlobCountFromCss(): number | undefined {
    const raw = getComputedStyle(document.documentElement).getPropertyValue(BLOB_COUNT_CSS_VARIABLE).trim();
    const value = Math.round(parseFloat(raw));
    return Number.isFinite(value) ? Math.min(MAX_BLOB_COUNT, Math.max(1, value)) : undefined;
  }

  /**
   * Converts any CSS color string into an RGB triple.
   *
   * Lets the canvas do the parsing: assigning a color to `fillStyle` normalizes it
   * to `#rrggbb` (or `rgba(...)` for translucent colors). An invalid value is
   * ignored by the canvas, which is detected via a sentinel value.
   *
   * @param value CSS color, e.g. `#582cc4` or `rgb(88 44 196)`
   * @returns the color as `[r, g, b]`, or `undefined` if it is empty or invalid
   */
  private parseColor(value: string): Rgb | undefined {
    const trimmed = value.trim();
    if (!trimmed) {
      return undefined;
    }
    const ctx = this.ctx;
    const previous = ctx.fillStyle;
    const sentinel = '#010203';
    ctx.fillStyle = sentinel;
    ctx.fillStyle = trimmed;
    const normalized = String(ctx.fillStyle);
    ctx.fillStyle = previous;
    if (normalized === sentinel && trimmed.toLowerCase() !== sentinel) {
      return undefined;
    }
    if (normalized.startsWith('#')) {
      const n = parseInt(normalized.slice(1, 7), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    const parts = normalized.match(/[\d.]+/g);
    return parts && parts.length >= 3 ? [Number(parts[0]), Number(parts[1]), Number(parts[2])] : undefined;
  }

  /**
   * Starts a smooth transition from the current colors to a new palette
   * (e.g. when the route switches the theme).
   *
   * The actual interpolation happens frame by frame in {@link updateColors}.
   * With reduced motion the new colors are applied instantly.
   *
   * @param target palette to fade to (one RGB triple per color slot)
   */
  private fadeToPalette(target: Rgb[]) {
    this.fromColors = this.currentColors.map(c => [...c] as Rgb);
    this.toColors = target;
    this.colorFadeStart = performance.now();
    if (this.reducedMotion) {
      this.currentColors = target.map(c => [...c] as Rgb);
      this.draw(20_000);
    }
  }

  /**
   * Advances a running palette transition.
   *
   * Interpolates every color slot between `fromColors` and `toColors` over
   * {@link COLOR_FADE_MS} using smoothstep easing. Does nothing when no
   * transition is active.
   *
   * @param now current time in ms (`performance.now()`)
   */
  private updateColors(now: number) {
    if (this.fromColors === this.toColors) {
      return;
    }
    const t = Math.min(1, (now - this.colorFadeStart) / COLOR_FADE_MS);
    const ease = t * t * (3 - 2 * t);
    this.currentColors = this.toColors.map((to, i) => {
      const from = this.fromColors[i];
      return [0, 1, 2].map(k => from[k] + (to[k] - from[k]) * ease) as Rgb;
    });
    if (t >= 1) {
      this.fromColors = this.toColors;
    }
  }

  /**
   * Renders one frame.
   *
   * Clears the canvas, then paints every blob with a radial gradient using the
   * `screen` blend mode (overlaps get lighter instead of muddy). If supported, the
   * blur is applied by the 2D context itself at low resolution, which is much
   * cheaper than a CSS blur on the full-size element.
   *
   * @param now animation time in ms; drives position and shape of the blobs.
   *            A fixed value yields a deterministic static frame.
   */
  private draw(now: number) {
    const {ctx, width: w, height: h} = this;
    this.updateColors(performance.now());

    ctx.globalCompositeOperation = 'source-over';
    ctx.filter = 'none';
    ctx.clearRect(0, 0, w, h);

    ctx.globalCompositeOperation = 'screen';
    if (this.supportsCtxFilter) {
      ctx.filter = `blur(${Math.round(Math.max(w, h) * 0.03)}px)`;
    }

    const size = Math.max(w, h);
    for (const blob of this.blobs) {
      const cx = (blob.x + Math.sin(now * blob.speed + blob.phase) * blob.orbitX) * w;
      const cy = (blob.y + Math.cos(now * blob.speed * 0.8 + blob.phase) * blob.orbitY) * h;
      const radius = blob.r * size * this.scale;
      const [r, g, b] = this.currentColors[blob.color];

      const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 1.1);
      gradient.addColorStop(0, `rgba(${r | 0}, ${g | 0}, ${b | 0}, 0.85)`);
      gradient.addColorStop(0.6, `rgba(${r | 0}, ${g | 0}, ${b | 0}, 0.55)`);
      gradient.addColorStop(1, `rgba(${r | 0}, ${g | 0}, ${b | 0}, 0.15)`);
      ctx.fillStyle = gradient;

      this.traceBlob(blob, cx, cy, radius, now);
      ctx.fill();
    }
  }

  /**
   * Traces a closed, smooth shape whose radius is deformed by
   * superimposed sine waves ("wobbly").
   *
   * Samples {@link POINTS_PER_BLOB} points around the center; each harmonic in
   * `blob.wobble` adds a sine offset to the radius. The points are then joined by
   * quadratic Béziers through the edge midpoints, which gives a curve without corners.
   * Only builds the path; the caller is responsible for filling it.
   *
   * @param blob blob whose wobble parameters are used
   * @param cx center x in canvas pixels
   * @param cy center y in canvas pixels
   * @param radius base radius in canvas pixels
   * @param now animation time in ms
   */
  private traceBlob(blob: Blob, cx: number, cy: number, radius: number, now: number) {
    const ctx = this.ctx;
    const pts: [number, number][] = [];
    for (let i = 0; i < POINTS_PER_BLOB; i++) {
      const angle = (i / POINTS_PER_BLOB) * Math.PI * 2;
      let factor = 1;
      for (const wb of blob.wobble) {
        factor += wb.amp * Math.sin(angle * wb.freq + now * wb.speed + wb.phase);
      }
      pts.push([cx + Math.cos(angle) * radius * factor, cy + Math.sin(angle) * radius * factor]);
    }

    // Smooth curve through the edge midpoints (quadratic Béziers)
    ctx.beginPath();
    const last = pts[pts.length - 1];
    ctx.moveTo((last[0] + pts[0][0]) / 2, (last[1] + pts[0][1]) / 2);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const next = pts[(i + 1) % pts.length];
      ctx.quadraticCurveTo(p[0], p[1], (p[0] + next[0]) / 2, (p[1] + next[1]) / 2);
    }
    ctx.closePath();
  }
}
