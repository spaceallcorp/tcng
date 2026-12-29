import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  Inject,
  Input,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  inject,
  signal,
  computed,
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import emailjs from '@emailjs/browser';
import { environment } from '../../../environments/environment';

export type ReportLanguage = 'en' | 'pt';
export type ModalStep = 'intro' | 'form' | 'success';

export interface ThreatReportUrls {
  en: string;
  pt: string;
}

const DEFAULT_REPORT_URLS: ThreatReportUrls = {
  en: 'https://marketing.host2africa.com/drive/docs/Cybersecurity_Report_Africa_DDoS_Attacks_2026.pdf',
  pt: 'https://marketing.host2africa.com/drive/docs/Relatorio_CiberSeguranca_Africa_Ataques_DDoS_2026.pdf',
};

@Component({
  selector: 'app-threat-report-popup',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe],
  templateUrl: './threat-report-popup.component.html',
  styleUrl: './threat-report-popup.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThreatReportPopupComponent implements OnInit, OnDestroy {
  private static hasAutoTriggeredInAppSession = false;

  private readonly isBrowser: boolean;
  private readonly translate = inject(TranslateService);

  @Input() page = '/';
  @Input() autoLaunch = true;
  @Input() countdownSeconds = 7;
  @Input() downloadUrls: ThreatReportUrls = DEFAULT_REPORT_URLS;

  readonly showLauncher = signal(false);
  readonly isOpen = signal(false);
  readonly modalStep = signal<ModalStep>('intro');
  readonly selectedLang = signal<ReportLanguage>('en');
  readonly launchSource = signal<string>('auto_launcher');
  readonly countdown = signal<number>(7);
  readonly isSubmitting = signal(false);
  readonly submitError = signal<string | null>(null);

  readonly activeDownloadUrl = computed(() => {
    const urls = this.downloadUrls || DEFAULT_REPORT_URLS;
    return this.selectedLang() === 'pt' ? urls.pt : urls.en;
  });

  // Form fields
  fullName = '';
  email = '';
  country = '';
  company = '';
  role = '';
  phone = '';
  consent = false;
  formSubmitted = false;

  private loadListener?: () => void;
  private countdownInterval?: ReturnType<typeof setInterval>;
  private autoOpenTimeout?: ReturnType<typeof setTimeout>;

  constructor(@Inject(PLATFORM_ID) platformId: object) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  ngOnInit(): void {
    if (!this.isBrowser) return;

    this.countdown.set(this.countdownSeconds);

    if (this.autoLaunch && !ThreatReportPopupComponent.hasAutoTriggeredInAppSession) {
      if (document.readyState === 'complete') {
        this.startAutoLauncher();
      } else {
        this.loadListener = () => this.startAutoLauncher();
        window.addEventListener('load', this.loadListener, { once: true });
      }
    }
  }

  ngOnDestroy(): void {
    this.clearTimers();
    if (this.isBrowser) {
      if (this.loadListener) {
        window.removeEventListener('load', this.loadListener);
        this.loadListener = undefined;
      }
      document.body.style.overflow = '';
    }
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.isOpen()) {
      this.close();
    }
  }

  private startAutoLauncher(): void {
    if (ThreatReportPopupComponent.hasAutoTriggeredInAppSession || !this.autoLaunch) {
      return;
    }
    ThreatReportPopupComponent.hasAutoTriggeredInAppSession = true;

    const totalSeconds = Math.max(1, this.countdownSeconds);
    this.countdown.set(totalSeconds);
    this.showLauncher.set(true);

    this.countdownInterval = setInterval(() => {
      const next = this.countdown() - 1;
      if (next >= 1) {
        this.countdown.set(next);
      }
    }, 1000);

    this.autoOpenTimeout = setTimeout(() => {
      this.clearTimers();
      this.showLauncher.set(false);
      this.open('auto_launcher', 'en');
    }, totalSeconds * 1000);
  }

  private clearTimers(): void {
    if (this.countdownInterval) {
      clearInterval(this.countdownInterval);
      this.countdownInterval = undefined;
    }
    if (this.autoOpenTimeout) {
      clearTimeout(this.autoOpenTimeout);
      this.autoOpenTimeout = undefined;
    }
  }

  dismissLauncher(event: Event): void {
    event.stopPropagation();
    this.clearTimers();
    this.showLauncher.set(false);
  }

  openFromLauncher(): void {
    this.clearTimers();
    this.showLauncher.set(false);
    this.open('launcher_click', 'en');
  }

  open(source: string, lang?: ReportLanguage): void {
    this.clearTimers();
    this.showLauncher.set(false);
    this.launchSource.set(source);
    if (lang) {
      this.selectedLang.set(lang);
    } else {
      this.selectedLang.set('en');
    }
    this.modalStep.set('intro');
    this.submitError.set(null);
    this.isOpen.set(true);

    if (this.isBrowser) {
      document.body.style.overflow = 'hidden';
      this.trackEvent('threat_report_modal_open', {
        source,
        page: this.page,
        lang: this.selectedLang(),
      });
    }
  }

  close(): void {
    this.isOpen.set(false);
    this.submitError.set(null);
    if (this.isBrowser) {
      document.body.style.overflow = '';
    }
  }

  selectLanguage(lang: ReportLanguage): void {
    this.selectedLang.set(lang);
  }

  proceedToForm(): void {
    this.submitError.set(null);
    this.modalStep.set('form');
  }

  backToIntro(): void {
    this.submitError.set(null);
    this.modalStep.set('intro');
  }

  isEmailValid(): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email.trim());
  }

  isFormValid(): boolean {
    return (
      this.fullName.trim().length >= 2 &&
      this.isEmailValid() &&
      this.country.trim().length >= 2 &&
      this.consent
    );
  }

  async submitLead(): Promise<void> {
    this.formSubmitted = true;
    this.submitError.set(null);

    if (!this.isFormValid() || this.isSubmitting()) {
      return;
    }

    this.isSubmitting.set(true);

    const nameParts = this.fullName.trim().split(/\s+/);
    const firstName = nameParts[0] || this.fullName.trim();
    const lastName = nameParts.slice(1).join(' ') || '-';
    const langUpper = this.selectedLang().toUpperCase();
    const defaultMessage = `Lead requested report download (Africa Cybersecurity Report — DDoS Attacks 2026 · ${langUpper} · page: ${this.page} · source: ${this.launchSource()}).`;

    const payload = {
      firstName,
      lastName,
      fullName: this.fullName.trim(),
      companyName: this.company.trim() || 'Not specified',
      companyPosition: this.role.trim() || 'Not specified',
      region: this.country.trim(),
      country: this.country.trim(),
      department: 'Threat Report 2026',
      email: this.email.trim(),
      phone: this.phone.trim() || 'Not specified',
      message: defaultMessage,
      reportLanguage: langUpper,
      consent: this.consent ? 'Accepted' : 'Declined',
    };

    try {
      const emailCfg = (environment as any).emailjs;
      if (emailCfg?.services?.servicos && emailCfg?.templates?.contactoPagina && emailCfg?.publicKeys?.servicos) {
        await emailjs.send(
          emailCfg.services.servicos,
          emailCfg.templates.contactoPagina,
          payload,
          { publicKey: emailCfg.publicKeys.servicos }
        );
      }

      this.trackEvent('threat_report_lead_submit', {
        lang: this.selectedLang(),
        page: this.page,
        source: this.launchSource(),
      });

      this.modalStep.set('success');
    } catch {
      this.submitError.set(this.translate.instant('tr.form.error'));
    } finally {
      this.isSubmitting.set(false);
    }
  }

  trackDownload(): void {
    this.trackEvent('threat_report_download', {
      lang: this.selectedLang(),
      source: `modal_${this.launchSource()}`,
      page: this.page,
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
