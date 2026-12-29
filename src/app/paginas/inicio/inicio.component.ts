import { Component, Inject, OnInit, PLATFORM_ID, ViewChild } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';
import { TranslatePipe } from '@ngx-translate/core';
import { MenuComponent } from '../../layout/menu/menu.component';
import { AngolacablesComponent } from '../../layout/angolacables/angolacables.component';
import { RodapeComponent } from '../../layout/rodape/rodape.component';
import { SliderComponent } from '../../layout/slider/slider.component';
import {
  ReportLanguage,
  ThreatReportPopupComponent,
} from '../../layout/threat-report-popup/threat-report-popup.component';

@Component({
  selector: 'app-inicio',
  imports: [
    MenuComponent,
    AngolacablesComponent,
    RodapeComponent,
    SliderComponent,
    RouterLink,
    TranslatePipe,
    ThreatReportPopupComponent,
  ],
  templateUrl: './inicio.component.html',
  styleUrl: './inicio.component.css',
})
export class InicioComponent implements OnInit {
  @ViewChild(ThreatReportPopupComponent)
  threatReportPopup?: ThreatReportPopupComponent;

  private readonly isBrowser: boolean;

  constructor(
    private auth: AuthService,
    private router: Router,
    @Inject(PLATFORM_ID) platformId: object
  ) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  ngOnInit(): void {
    if (this.isBrowser) {
      const videoElement = document.getElementById('promoVideo') as HTMLVideoElement;
      if (videoElement) {
        videoElement.muted = true;
      }
    }

    this.auth.isAuthenticated$.subscribe((isAuthenticated) => {
      if (isAuthenticated) {
        this.router.navigate(['/painel']);
      }
    });
  }

  login(): void {
    this.auth.loginWithRedirect();
  }

  openReportPopup(lang: ReportLanguage): void {
    if (this.isBrowser) {
      const w = window as unknown as { gtag?: (...args: unknown[]) => void };
      if (typeof w.gtag === 'function') {
        w.gtag('event', 'threat_report_cta_click', {
          source: 'home_banner',
          page: '/',
          lang,
        });
      }
    }
    this.threatReportPopup?.open('home_banner', lang);
  }
}
