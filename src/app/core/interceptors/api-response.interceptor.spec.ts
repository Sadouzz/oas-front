import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { apiResponseInterceptor } from './api-response.interceptor';

describe('apiResponseInterceptor', () => {
  let httpClient: HttpClient;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([apiResponseInterceptor])), provideHttpClientTesting()]
    });
    httpClient = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('unwraps the API envelope for the VAPID public key as a string', () => {
    let receivedKey: string | undefined;
    httpClient.get<string>('/api/push/public-key').subscribe(key => receivedKey = key);

    httpTesting.expectOne('/api/push/public-key').flush({
      status: 200,
      success: true,
      message: 'OK',
      data: 'BElongPublicKey'
    });

    expect(receivedKey).toBe('BElongPublicKey');
  });

  it('preserves Spring pagination metadata while unwrapping the envelope', () => {
    let received: any;
    httpClient.get<any>('/api/factures').subscribe(value => received = value);
    const page = { content: [{ id: 4 }], number: 0, size: 20, totalElements: 1, totalPages: 1 };

    httpTesting.expectOne('/api/factures').flush({ status: 200, success: true, data: page });

    expect(received).toEqual(page);
    expect(received.content[0].id).toBe(4);
    expect(received.totalElements).toBe(1);
  });

  it('unwraps valid falsy payloads without treating them as absent', () => {
    let received: unknown = 'not-set';
    httpClient.get<unknown>('/api/flags').subscribe(value => received = value);

    httpTesting.expectOne('/api/flags').flush({ status: 200, success: true, data: false });

    expect(received).toBe(false);
  });

  it('leaves raw PDF responses untouched', () => {
    const pdf = new Blob(['pdf bytes'], { type: 'application/pdf' });
    let received: Blob | undefined;
    httpClient.get('/api/factures/4/pdf', { responseType: 'blob' }).subscribe(value => received = value);

    httpTesting.expectOne('/api/factures/4/pdf').flush(pdf);

    expect(received).toBe(pdf);
    expect(received?.type).toBe('application/pdf');
  });
});
