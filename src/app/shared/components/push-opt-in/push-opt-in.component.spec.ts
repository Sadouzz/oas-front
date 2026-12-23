import { vi } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { environment } from '../../../../environments/environment';
import { PushOptInComponent } from './push-opt-in.component';

describe('PushOptInComponent', () => {
  const api = `${environment.apiUrl}/api/push`;
  const initialProduction = environment.production;
  let existing: object | null;
  let permission: NotificationPermission;
  let subscription: { toJSON: () => object; unsubscribe: ReturnType<typeof vi.fn> };
  let subscribe: ReturnType<typeof vi.fn>;
  let http: HttpTestingController;
  const serviceWorkerDescriptor = Object.getOwnPropertyDescriptor(navigator, 'serviceWorker');

  const settle = () => new Promise(resolve => setTimeout(resolve, 20));

  async function open(): Promise<ComponentFixture<PushOptInComponent>> {
    const fixture = TestBed.createComponent(PushOptInComponent);
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
    return fixture;
  }

  const banner = (fixture: ComponentFixture<PushOptInComponent>) =>
    (fixture.nativeElement as HTMLElement).textContent!.includes('Recevoir les notifications');

  beforeEach(() => {
    localStorage.removeItem('oas_push_choice');
    environment.production = true;
    existing = null;
    permission = 'default';
    subscription = {
      toJSON: () => ({ endpoint: 'https://push.test/1', keys: { p256dh: 'a', auth: 'b' } }),
      unsubscribe: vi.fn().mockResolvedValue(true),
    };
    subscribe = vi.fn(async () => subscription);
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        ready: Promise.resolve({
          pushManager: { getSubscription: async () => existing, subscribe },
        } as unknown as ServiceWorkerRegistration),
      },
    });
    vi.stubGlobal('Notification', {
      get permission() { return permission; },
      requestPermission: vi.fn(async () => (permission = 'granted')),
    });
    vi.stubGlobal('PushManager', class {});
    vi.stubGlobal('isSecureContext', true);
    TestBed.configureTestingModule({
      imports: [PushOptInComponent],
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: AuthService, useValue: { isAuthenticated: () => true } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.unstubAllGlobals();
    if (serviceWorkerDescriptor) {
      Object.defineProperty(navigator, 'serviceWorker', serviceWorkerDescriptor);
    } else {
      Reflect.deleteProperty(navigator, 'serviceWorker');
    }
    environment.production = initialProduction;
    localStorage.removeItem('oas_push_choice');
  });

  it('proposes notifications while no choice was made', async () => {
    expect(banner(await open())).toBe(true);
  });

  it('stays hidden on later visits once dismissed', async () => {
    const fixture = await open();
    fixture.componentInstance.dismiss();
    fixture.detectChanges();
    expect(banner(fixture)).toBe(false);
    expect(banner(await open())).toBe(false);
  });

  it('stays hidden when already subscribed or blocked by the browser', async () => {
    permission = 'denied';
    expect(banner(await open())).toBe(false);
    permission = 'granted';
    existing = {};
    expect(banner(await open())).toBe(false);
  });

  it('remembers activation and restores a lost subscription without asking', async () => {
    const fixture = await open();
    const enabling = fixture.componentInstance.enable();
    await settle();
    http.expectOne(`${api}/public-key`).flush('AAAA', {});
    await settle();
    http.expectOne(`${api}/subscription`).flush({});
    await enabling;
    fixture.detectChanges();
    expect(banner(fixture)).toBe(false);

    const next = await open();
    expect(banner(next)).toBe(false);
    http.expectOne(`${api}/public-key`).flush('AAAA');
    await settle();
    http.expectOne(`${api}/subscription`).flush({});
    await settle();
    expect(subscribe).toHaveBeenCalledTimes(2);
  });

  it('shows the error and does not remember a failed activation', async () => {
    const fixture = await open();
    const enabling = fixture.componentInstance.enable();
    await settle();
    http.expectOne(`${api}/public-key`).flush('AAAA');
    await settle();
    http.expectOne(`${api}/subscription`).flush('ko', { status: 500, statusText: 'Error' });
    await enabling;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')).not.toBeNull();
    expect(subscription.unsubscribe).toHaveBeenCalled();
    expect(localStorage.getItem('oas_push_choice')).toBeNull();
  });
});
