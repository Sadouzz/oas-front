import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ClientEmailTemplateConfig, ClientEmailTemplateUpdateRequest } from './email-template.model';

@Injectable({ providedIn: 'root' })
export class EmailTemplateService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/api/email-templates`;

  getAll(): Observable<ClientEmailTemplateConfig[]> {
    return this.http.get<ClientEmailTemplateConfig[]>(this.api);
  }

  getByCode(code: string): Observable<ClientEmailTemplateConfig> {
    return this.http.get<ClientEmailTemplateConfig>(`${this.api}/${encodeURIComponent(code)}`);
  }

  update(code: string, payload: ClientEmailTemplateUpdateRequest): Observable<ClientEmailTemplateConfig> {
    return this.http.put<ClientEmailTemplateConfig>(`${this.api}/${encodeURIComponent(code)}`, payload);
  }

  reset(code: string): Observable<ClientEmailTemplateConfig> {
    return this.http.post<ClientEmailTemplateConfig>(`${this.api}/${encodeURIComponent(code)}/reset`, {});
  }
}
