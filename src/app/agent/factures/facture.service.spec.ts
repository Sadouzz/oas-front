import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../../environments/environment';
import { FactureService } from './facture.service';

describe('FactureService', () => {
  let service: FactureService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(FactureService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends only populated search and pagination filters', () => {
    service.getAll({ page: 0, size: 20, sort: 'dateCreation,desc', clientId: 73 }).subscribe();

    const request = http.expectOne(req => req.url === `${environment.apiUrl}/api/factures`);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('page')).toBe('0');
    expect(request.request.params.get('clientId')).toBe('73');
    expect(request.request.params.get('sort')).toBe('dateCreation,desc');
    request.flush({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 20 });
  });

  it('creates a facture with the selected backend fields', () => {
    const payload = {
      clientId: 73,
      vehiculeId: 18,
      ordreReparationId: 22,
      modePaiement: 'WAVE',
      appliquerTVA: true,
      pdfLayoutKey: 'SANS_ENTETE' as const
    };
    service.create(payload).subscribe();

    const request = http.expectOne(`${environment.apiUrl}/api/factures/creer`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(payload);
    request.flush({ id: 91, numero: 'FAC-91' });
  });

  it('requests a downloadable PDF using the requested layout', () => {
    service.downloadPdf(91, 'SANS_ENTETE').subscribe();
    const request = http.expectOne(`${environment.apiUrl}/api/factures/91/pdf?layoutKey=SANS_ENTETE`);
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['pdf'], { type: 'application/pdf' }));
  });
});
