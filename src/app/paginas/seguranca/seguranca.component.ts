import {
  ChangeDetectionStrategy,
  Component,
  Inject,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  ViewChild,
  signal,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Ad2Component } from '../../layout/ad2/ad2.component';
import { MenuComponent } from '../../layout/menu/menu.component';
import { RodapeComponent } from '../../layout/rodape/rodape.component';
import {
  ReportLanguage,
  ThreatReportPopupComponent,
} from '../../layout/threat-report-popup/threat-report-popup.component';

@Component({
  selector: 'app-seguranca',
  standalone: true,
  imports: [
    RouterLink,
    Ad2Component,
    MenuComponent,
    RodapeComponent,
    TranslatePipe,
    ThreatReportPopupComponent,
  ],
  templateUrl: './seguranca.component.html',
  styleUrl: './seguranca.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SegurancaComponent implements OnInit, OnDestroy {
  @ViewChild(ThreatReportPopupComponent)
  threatReportPopup?: ThreatReportPopupComponent;

  private readonly isBrowser: boolean;
  private readonly slideDurationMs = 8000;
  private readonly totalSlides = 2;

  readonly activeSlide = signal(0);
  readonly activeLayer = signal(0);

  private slideTimer?: ReturnType<typeof setTimeout>;
  private isMousePaused = false;
  private isTabHidden = false;
  private touchStartX = 0;
  private visibilityListener?: () => void;

  constructor(@Inject(PLATFORM_ID) platformId: object) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  ngOnInit(): void {
    if (!this.isBrowser) return;

    this.isTabHidden = document.hidden;
    this.visibilityListener = () => {
      this.isTabHidden = document.hidden;
      if (this.isTabHidden) {
        this.clearSlideTimer();
      } else {
        this.scheduleNextSlide();
      }
    };
    document.addEventListener('visibilitychange', this.visibilityListener);
    this.scheduleNextSlide();
  }

  ngOnDestroy(): void {
    this.clearSlideTimer();
    if (this.isBrowser && this.visibilityListener) {
      document.removeEventListener('visibilitychange', this.visibilityListener);
      this.visibilityListener = undefined;
    }
  }

  private clearSlideTimer(): void {
    if (this.slideTimer) {
      clearTimeout(this.slideTimer);
      this.slideTimer = undefined;
    }
  }

  private scheduleNextSlide(): void {
    this.clearSlideTimer();
    if (!this.isBrowser || this.isMousePaused || this.isTabHidden) {
      return;
    }
    this.slideTimer = setTimeout(() => {
      this.activeSlide.update((current) => (current + 1) % this.totalSlides);
      this.scheduleNextSlide();
    }, this.slideDurationMs);
  }

  goToSlide(index: number): void {
    const normalized = ((index % this.totalSlides) + this.totalSlides) % this.totalSlides;
    this.activeSlide.set(normalized);
    this.scheduleNextSlide();
  }

  nextSlide(): void {
    this.goToSlide(this.activeSlide() + 1);
  }

  prevSlide(): void {
    this.goToSlide(this.activeSlide() - 1);
  }

  onHeroPointerEnter(event: PointerEvent): void {
    if (event.pointerType === 'mouse') {
      this.isMousePaused = true;
      this.clearSlideTimer();
    }
  }

  onHeroPointerLeave(event: PointerEvent): void {
    if (event.pointerType === 'mouse') {
      this.isMousePaused = false;
      this.scheduleNextSlide();
    }
  }

  onHeroKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.prevSlide();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.nextSlide();
    }
  }

  onTouchStart(event: TouchEvent): void {
    if (event.touches.length > 0) {
      this.touchStartX = event.touches[0].clientX;
    }
  }

  onTouchEnd(event: TouchEvent): void {
    if (event.changedTouches.length === 0) return;
    const deltaX = event.changedTouches[0].clientX - this.touchStartX;
    if (Math.abs(deltaX) > 45) {
      if (deltaX < 0) {
        this.nextSlide();
      } else {
        this.prevSlide();
      }
    }
  }

  selectLayer(index: number): void {
    this.activeLayer.set(index);
  }

  scrollToSection(sectionId: string): void {
    if (!this.isBrowser) return;
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  openReportPopup(source: string, lang: ReportLanguage): void {
    if (this.isBrowser) {
      const w = window as unknown as { gtag?: (...args: unknown[]) => void };
      if (typeof w.gtag === 'function') {
        w.gtag('event', 'threat_report_cta_click', {
          source,
          page: '/security',
          lang,
        });
      }
    }
    this.threatReportPopup?.open(source, lang);
  }
}
