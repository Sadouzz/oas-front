import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../../environments/environment';
import { RecuService } from './recu.service';

describe('RecuService', () => {
  let service: RecuService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(RecuService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('requests the selected page of the combined receipt history', () => {
    service.getHistorique({ numeroClient: 'CL-12', page: 2, size: 10 }).subscribe();
    const request = http.expectOne(req => req.url === `${environment.apiUrl}/api/recus/historique`);
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('numeroClient')).toBe('CL-12');
    request.flush({ content: [], totalElements: 21, totalPages: 3, number: 2, size: 10 });
  });

  it('omits empty filters while preserving valid zero-based pagination values', () => {
    service.getEnCours({ numeroClient: 'CL-12', numeroRecu: '', page: 0, size: 25 }).subscribe();

    const request = http.expectOne(req => req.url === `${environment.apiUrl}/api/recus/en-cours`);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.keys().sort()).toEqual(['numeroClient', 'page', 'size']);
    expect(request.request.params.get('page')).toBe('0');
    expect(request.request.params.get('numeroClient')).toBe('CL-12');
    request.flush({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 25 });
  });

  it('submits a client payment to the consolidated receipt endpoint', () => {
    const payment = { montant: 500000, modePaiement: 'WAVE', remarque: 'Avance client' };
    service.verserPourClient(42, payment).subscribe();

    const request = http.expectOne(`${environment.apiUrl}/api/recus/client/42/versements`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(payment);
    request.flush({ id: 11, clientId: 42, montantPaye: 500000, resteAPayer: 0, avanceDisponible: 500000 });
  });

  it('includes the selected layout when requesting a receipt PDF', () => {
    service.downloadPdf(11, 'SANS_ENTETE').subscribe();
    const request = http.expectOne(`${environment.apiUrl}/api/recus/11/pdf?layoutKey=SANS_ENTETE`);
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['pdf'], { type: 'application/pdf' }));
  });

  it('retains backend validation errors for the form to display', () => {
    let receivedStatus: number | undefined;
    service.verserPourClient(42, { montant: -1 }).subscribe({ error: error => receivedStatus = error.status });
    const request = http.expectOne(`${environment.apiUrl}/api/recus/client/42/versements`);
    request.flush({ status: 400, message: 'Le montant doit être positif.' }, { status: 400, statusText: 'Bad Request' });
    expect(receivedStatus).toBe(400);
  });
});
