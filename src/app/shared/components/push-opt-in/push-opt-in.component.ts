import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { NavigationEnd, Router } from '@angular/router';
import { filter, firstValueFrom } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../../../core/services/auth.service';
import { environment } from '../../../../environments/environment';

/** Choix fait sur cet ordinateur : la proposition n'est plus réaffichée ensuite. */
const CHOICE_KEY = 'oas_push_choice';
type PushChoice = 'enabled' | 'dismissed';

@Component({
  selector: 'app-push-opt-in',
  standalone: true,
  template: `
    @if (authenticated() && visible()) {
      <div class="fixed bottom-4 right-4 z-[70] max-w-[calc(100vw-2rem)] rounded-xl border border-oas-line bg-white px-3 py-2 shadow-lg">
        <div class="flex items-center gap-2">
          <span class="text-xs text-oas-ink">Recevoir les notifications</span>
          <button type="button" (click)="enable()" [disabled]="busy()" class="rounded-lg bg-oas-accent px-2.5 py-1.5 text-xs font-bold text-white disabled:opacity-50">{{ busy() ? '…' : 'Activer' }}</button>
          <button type="button" (click)="dismiss()" aria-label="Ne plus proposer les notifications" title="Ne plus proposer" class="flex h-7 w-7 items-center justify-center rounded-lg text-oas-muted hover:bg-oas-bg">
            <svg class="h-4 w-4" aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        @if (error()) { <p class="mt-1 max-w-[260px] text-xs text-red-600" role="alert">{{ error() }}</p> }
      </div>
    }
  `
})
export class PushOptInComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly api = `${environment.apiUrl}/api/push`;
  readonly authenticated = signal(false);
  readonly visible = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');

  ngOnInit(): void {
    const supported = environment.production && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext;
    if (supported) void this.restore();
    this.refreshAuth();
    this.router.events.pipe(filter(event => event instanceof NavigationEnd), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.refreshAuth());
  }

  private refreshAuth(): void { this.authenticated.set(this.auth.isAuthenticated()); }

  /** Affiche la proposition seulement si aucun choix n'a encore été fait sur cet ordinateur. */
  private async restore(): Promise<void> {
    try {
      const registration = await navigator.serviceWorker.ready;
      if (await registration.pushManager.getSubscription()) {
        this.saveChoice('enabled');
        return;
      }
      const choice = this.readChoice();
      // Déjà activées ici mais abonnement perdu (expiré, cache vidé) : on le recrée sans redemander.
      if (choice === 'enabled' && Notification.permission === 'granted') {
        await this.subscribe();
        return;
      }
      this.visible.set(choice !== 'dismissed' && Notification.permission !== 'denied');
    } catch (error) {
      console.warn('Notifications push indisponibles', error);
    }
  }

  dismiss(): void {
    this.saveChoice('dismissed');
    this.visible.set(false);
  }

  async enable(): Promise<void> {
    if (!this.authenticated() || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      if (Notification.permission !== 'granted' && await Notification.requestPermission() !== 'granted') {
        throw new Error('Autorisez les notifications dans le navigateur pour les activer.');
      }
      await this.subscribe();
      this.saveChoice('enabled');
      this.visible.set(false);
    } catch (error: any) {
      this.error.set(error?.message || 'Impossible d’activer les notifications.');
    } finally { this.busy.set(false); }
  }

  private async subscribe(): Promise<void> {
    const key = await firstValueFrom(this.http.get<string>(`${this.api}/public-key`));
    if (!key) throw new Error('Le service de notifications n’est pas configuré.');
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: this.decodeVapidKey(key) as BufferSource
    });
    try {
      const json = subscription.toJSON();
      if (!json.endpoint || !json.keys?.['p256dh'] || !json.keys?.['auth']) throw new Error('Abonnement du navigateur incomplet.');
      await firstValueFrom(this.http.put(`${this.api}/subscription`, { endpoint: json.endpoint, p256dh: json.keys['p256dh'], auth: json.keys['auth'] }));
    } catch (error) {
      // Sinon le navigateur se croirait abonné alors que le serveur ne l'est pas.
      await subscription.unsubscribe().catch(() => false);
      throw error;
    }
  }

  private readChoice(): PushChoice | null {
    try { return localStorage.getItem(CHOICE_KEY) as PushChoice | null; } catch { return null; }
  }

  private saveChoice(choice: PushChoice): void {
    try { localStorage.setItem(CHOICE_KEY, choice); } catch { /* stockage indisponible */ }
  }

  private decodeVapidKey(key: string): Uint8Array {
    const padded = key + '='.repeat((4 - key.length % 4) % 4);
    const binary = window.atob(padded.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }
}
