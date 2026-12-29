import {
  ChangeDetectionStrategy,
  Component,
  Inject,
  OnInit,
  PLATFORM_ID,
  inject,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Meta } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { MenuComponent } from '../../layout/menu/menu.component';
import { RodapeComponent } from '../../layout/rodape/rodape.component';

@Component({
  selector: 'app-security-report',
  standalone: true,
  imports: [RouterLink, MenuComponent, RodapeComponent, TranslatePipe],
  templateUrl: './security-report.component.html',
  styleUrl: './security-report.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SecurityReportComponent implements OnInit {
  private readonly isBrowser: boolean;
  private readonly meta = inject(Meta);

  readonly pdfUrlEn =
    'https://marketing.host2africa.com/drive/docs/Cybersecurity_Report_Africa_DDoS_Attacks_2026.pdf';
  readonly pdfUrlPt =
    'https://marketing.host2africa.com/drive/docs/Relatorio_CiberSeguranca_Africa_Ataques_DDoS_2026.pdf';

  constructor(@Inject(PLATFORM_ID) platformId: object) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  ngOnInit(): void {
    this.meta.updateTag({
      name: 'description',
      content:
        'Nigeria, Angola, and South Africa: the attacks, the laws, and what we saw on our network in 2026. Download the Africa Cybersecurity Report — DDoS Attacks 2026 by Shields2Africa & TelCables Nigeria.',
    });

    this.trackEvent('threat_report_page_view', {
      page: '/security/report',
    });
  }

  trackDownload(lang: 'en' | 'pt', source: 'hero' | 'final_cta'): void {
    this.trackEvent('threat_report_download', {
      lang,
      source,
      page: '/security/report',
    });
  }

  private trackEvent(eventName: string, params: Record<string, string>): void {
    if (!this.isBrowser) return;
    const w = window as unknown as { gtag?: (...args: unknown[]) => void };
    if (typeof w.gtag === 'function') {
      w.gtag('event', eventName, params);
    }
  }
}
