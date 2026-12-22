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
  let subscription: { toJSON: () => object; unsubscribe: jasmine.Spy };
  let subscribe: jasmine.Spy;
  let http: HttpTestingController;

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
      unsubscribe: jasmine.createSpy().and.resolveTo(true),
    };
    subscribe = jasmine.createSpy().and.callFake(async () => subscription);
    spyOnProperty(navigator.serviceWorker, 'ready').and.returnValue(Promise.resolve({
      pushManager: { getSubscription: async () => existing, subscribe },
    } as unknown as ServiceWorkerRegistration));
    spyOnProperty(Notification, 'permission').and.callFake(() => permission);
    spyOn(Notification, 'requestPermission').and.callFake(async () => (permission = 'granted'));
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
    environment.production = initialProduction;
    localStorage.removeItem('oas_push_choice');
  });

  it('proposes notifications while no choice was made', async () => {
    expect(banner(await open())).toBeTrue();
  });

  it('stays hidden on later visits once dismissed', async () => {
    const fixture = await open();
    fixture.componentInstance.dismiss();
    fixture.detectChanges();
    expect(banner(fixture)).toBeFalse();
    expect(banner(await open())).toBeFalse();
  });

  it('stays hidden when already subscribed or blocked by the browser', async () => {
    permission = 'denied';
    expect(banner(await open())).toBeFalse();
    permission = 'granted';
    existing = {};
    expect(banner(await open())).toBeFalse();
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
    expect(banner(fixture)).toBeFalse();

    const next = await open();
    expect(banner(next)).toBeFalse();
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
