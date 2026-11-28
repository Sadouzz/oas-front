import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface ProformaEmailDecisionInfo {
  numero: string;
  action: 'ACCEPTER' | 'REFUSER';
  montantTotal: number | null;
}

export interface ProformaEmailDecisionResult {
  statut: 'ACCEPTE' | 'REJETE';
  message: string;
}

@Injectable({ providedIn: 'root' })
export class ProformaEmailDecisionService {
  private http = inject(HttpClient);
  private api = `${environment.apiUrl}/api/proformas/email-decision`;

  getInfo(token: string): Observable<ProformaEmailDecisionInfo> {
    return this.http.get<ProformaEmailDecisionInfo>(`${this.api}/${encodeURIComponent(token)}`);
  }

  respond(token: string): Observable<ProformaEmailDecisionResult> {
    return this.http.post<ProformaEmailDecisionResult>(`${this.api}/${encodeURIComponent(token)}`, {});
  }
}
