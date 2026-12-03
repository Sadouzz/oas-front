import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { extractContent } from '../../../shared/models/api-response.model';
import { ActivityLog, ActivityLogFilters } from './activity-log.model';

@Injectable({ providedIn: 'root' })
export class ActivityLogService {
  private http = inject(HttpClient);
  private api = `${environment.apiUrl}/api/activity-logs`;

  /** Liste paginée (réponse brute ApiResponse<PageResponse<ActivityLog>>). */
  search(filters: ActivityLogFilters): Observable<any> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value === undefined || value === null || value === '') continue;
      params = params.set(key, String(value));
    }
    return this.http.get<any>(this.api, { params });
  }

  getById(id: number): Observable<ActivityLog> {
    return this.http.get<any>(`${this.api}/${id}`).pipe(map(res => res?.data ?? res));
  }

  getModules(): Observable<string[]> {
    return this.http.get<any>(`${this.api}/modules`).pipe(map(res => extractContent<string>(res)));
  }

  getActionTypes(): Observable<string[]> {
    return this.http.get<any>(`${this.api}/action-types`).pipe(map(res => extractContent<string>(res)));
  }
}
