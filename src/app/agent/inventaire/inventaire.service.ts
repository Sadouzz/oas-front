import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AlerteStock, InventaireResponse, PieceMouvementListResponse, PageResponse } from '../../shared/models';

export interface LigneInventaire {
  id: number;
  designation: string;
  reference: string;
  categorie: string | null;
  stockMagasin: number;
  stockAtelier: number;
  qteReelle: number;
  seuilMinimum: number;
}

export type { AlerteStock, InventaireResponse, PieceMouvementListResponse };

@Injectable({ providedIn: 'root' })
export class StockService {
  private http = inject(HttpClient);
  private api = `${environment.apiUrl}/api/stock`;

  entree(pieceId: number, quantite: number, motif: string): Observable<PieceMouvementListResponse> {
    return this.http.post<PieceMouvementListResponse>(`${this.api}/entree`, { pieceId, quantite, motif });
  }

  sortie(pieceId: number, quantite: number, motif: string): Observable<PieceMouvementListResponse> {
    return this.http.post<PieceMouvementListResponse>(`${this.api}/sortie`, { pieceId, quantite, motif });
  }

  ajustement(pieceId: number, stockMagasin: number, stockAtelier: number, motif: string): Observable<PieceMouvementListResponse> {
    return this.http.post<PieceMouvementListResponse>(`${this.api}/ajustement`, { pieceId, stockMagasin, stockAtelier, motif });
  }

  listerInventaire(keyword: string, page: number, size: number): Observable<PageResponse<LigneInventaire>> {
    return this.http.get<PageResponse<LigneInventaire>>(`${environment.apiUrl}/api/inventaire`, {
      params: { keyword, page, size }
    });
  }

  inventaire(
    pieceId: number,
    stockMagasinPhysique: number,
    stockAtelierPhysique: number,
    motif: string
  ): Observable<InventaireResponse> {
    return this.http.post<InventaireResponse>(`${environment.apiUrl}/api/inventaire/compter`, {
      pieceId,
      stockMagasinPhysique,
      stockAtelierPhysique,
      motif,
    });
  }
}
