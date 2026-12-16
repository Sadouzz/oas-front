import { PUBLIC_REQUEST } from '../../core/interceptors/auth.interceptor';
import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class DocumentShareService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/api/document-shares`;

  async whatsapp(type: 'factures' | 'notes', id: number): Promise<string> {
    const partage = await firstValueFrom(this.http.post<{ token: string; code: string; telephone: string }>(
      `${this.api}/${type}/${id}`, null,
    ));
    const lien = new URL('/document-partage', window.location.origin);
    lien.hash = partage.token;
    const message = `Bonjour, voici votre document OAS : ${lien.href}\nCode : ${partage.code}\nSaisissez votre numéro et le code pour télécharger le PDF. Le lien expire dans 24 h et permet un seul téléchargement.`;
    return `https://wa.me/${partage.telephone}?text=${encodeURIComponent(message)}`;
  }

  verifier(token: string, telephone: string, code: string) {
    return this.http.post(`${this.api}/verification`, { token, telephone, code }, {
      responseType: 'blob', context: new HttpContext().set(PUBLIC_REQUEST, true),
    });
  }
}
