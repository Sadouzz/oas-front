import { SkeletonComponent } from '../../../shared/components/skeleton/skeleton.component';
import { ChangeDetectorRef, Component, DestroyRef, inject, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, catchError, debounceTime, distinctUntilChanged, forkJoin, map, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  LucideSearch, LucideActivity, LucideRefreshCw, LucideX, LucideShieldAlert, LucideFilterX,
} from '@lucide/angular';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import { BasePaginatedComponent } from '../../../shared/components/base-paginated.component';
import { extractContent } from '../../../shared/models/api-response.model';
import { Garage } from '../../../shared/models/garage.model';
import { GarageService } from '../../../services/garage.service';
import { AuthService } from '../../../core/services/auth.service';
import { ActivityLogService } from './activity-log.service';
import { ActivityLog, ActivityLogFilters } from './activity-log.model';

const ACTION_LABELS: Record<string, string> = {
  CONSULTATION: 'Consultation',
  TELECHARGEMENT: 'Téléchargement',
  CREATION: 'Création',
  MODIFICATION: 'Modification',
  SUPPRESSION: 'Suppression',
  AUTRE: 'Autre',
};

const ACTION_CLASSES: Record<string, string> = {
  CONSULTATION: 'bg-slate-100 text-slate-700',
  TELECHARGEMENT: 'bg-blue-100 text-blue-700',
  CREATION: 'bg-emerald-100 text-emerald-700',
  MODIFICATION: 'bg-orange-100 text-orange-700',
  SUPPRESSION: 'bg-red-100 text-red-700',
  AUTRE: 'bg-slate-50 text-slate-500',
};

const ROLE_LABELS: Record<string, string> = {
  SUPER_AGENT: 'Super agent',
  MASTER: 'Master',
  AGENT: 'Agent',
  CHEF_ATELIER: "Chef d'atelier",
  AGENT_MAGASIN: 'Magasinier',
  CLIENT: 'Client',
  TECHNICIEN: 'Technicien',
};

interface EntityLookupRule {
  apiSegment: string;
  modules: string[];
  extract: (dto: any) => string | null;
}

const ENTITY_LOOKUP_RULES: EntityLookupRule[] = [
  { apiSegment: 'ordres-reparation', modules: ['ORDRE_REPARATION', 'ORDRES_REPARATION', 'OR'], extract: d => d?.numero || null },
  { apiSegment: 'ordres-travail', modules: ['ORDRE_TRAVAIL', 'ORDRES_TRAVAIL', 'OT'], extract: d => d?.numero || null },
  { apiSegment: 'fiches-atelier', modules: ['FICHE_ATELIER', 'FICHES_ATELIER'], extract: d => d?.numero || null },
  { apiSegment: 'factures', modules: ['FACTURE', 'FACTURES'], extract: d => d?.numero || null },
  { apiSegment: 'notes-de-prix', modules: ['NOTE_DE_PRIX', 'NOTE_PRIX', 'NOTES_DE_PRIX', 'NOTES_PRIX'], extract: d => d?.numero || null },
  { apiSegment: 'proformas', modules: ['PROFORMA', 'PROFORMAS'], extract: d => d?.numero || null },
  { apiSegment: 'devis-previsionnels', modules: ['DEVIS', 'DEVIS_PREVISIONNEL', 'DEVIS_PREVISIONNELS'], extract: d => d?.numero || null },
  { apiSegment: 'bons-de-commande', modules: ['BON_COMMANDE', 'BON_DE_COMMANDE', 'BONS_COMMANDE', 'BC'], extract: d => d?.numero || null },
  { apiSegment: 'bons-de-sortie', modules: ['BON_SORTIE', 'BON_DE_SORTIE', 'BONS_SORTIE', 'BS'], extract: d => d?.reference || d?.numero || null },
  { apiSegment: 'bons-de-livraison', modules: ['BON_LIVRAISON', 'BON_DE_LIVRAISON', 'BONS_LIVRAISON', 'BL'], extract: d => d?.numero || null },
  { apiSegment: 'bons-de-reception', modules: ['BON_RECEPTION', 'BON_DE_RECEPTION', 'BONS_RECEPTION', 'BR'], extract: d => d?.numero || null },
  { apiSegment: 'avoirs-ttc', modules: ['AVOIR_TTC', 'AVOIRS_TTC'], extract: d => d?.numero || null },
  { apiSegment: 'avoirs-ht', modules: ['AVOIR_HT', 'AVOIRS_HT'], extract: d => d?.numero || null },
  { apiSegment: 'recus', modules: ['RECU', 'RECUS', 'GESTION_RECU'], extract: d => d?.numeroRecu || d?.numero || null },
  { apiSegment: 'rendez-vous', modules: ['RENDEZ_VOUS', 'RENDEZVOUS', 'RDV'], extract: d => d?.numero || null },
  { apiSegment: 'vehicules', modules: ['VEHICULE', 'VEHICULES'], extract: d => d?.immatriculation || null },
  {
    apiSegment: 'clients',
    modules: ['CLIENT', 'CLIENTS'],
    extract: d => d?.matricule || d?.codeClient || ([d?.firstName, d?.lastName].filter(Boolean).join(' ') || null),
  },
  { apiSegment: 'pieces-detachees', modules: ['PIECE', 'PIECE_DETACHEE', 'PIECES_DETACHEES', 'STOCK'], extract: d => d?.numero || d?.reference || null },
  { apiSegment: 'diagnostics', modules: ['DIAGNOSTIC', 'DIAGNOSTICS'], extract: d => d?.numero || d?.ordreReparationNumero || null },
  { apiSegment: 'fournisseurs', modules: ['FOURNISSEUR', 'FOURNISSEURS'], extract: d => d?.nom || null },
  { apiSegment: 'techniciens', modules: ['TECHNICIEN', 'TECHNICIENS'], extract: d => [d?.firstName, d?.lastName].filter(Boolean).join(' ') || d?.matricule || null },
  { apiSegment: 'users', modules: ['USER', 'USERS', 'UTILISATEUR', 'UTILISATEURS'], extract: d => [d?.firstName, d?.lastName].filter(Boolean).join(' ') || d?.login || d?.username || null },
];

@Component({
  selector: 'app-activity-logs',
  standalone: true,
  imports: [
    SkeletonComponent,
    FormsModule, PaginationComponent,
    LucideSearch, LucideActivity, LucideRefreshCw, LucideX, LucideShieldAlert, LucideFilterX,
  ],
  templateUrl: './activity-logs.component.html',
})
export class ActivityLogsComponent extends BasePaginatedComponent implements OnInit {
  private cdr = inject(ChangeDetectorRef);
  private destroyRef = inject(DestroyRef);
  private http = inject(HttpClient);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private service = inject(ActivityLogService);
  private garageService = inject(GarageService);
  private authService = inject(AuthService);

  override pageSize = 20;

  logs: ActivityLog[] = [];
  loading = false;
  accessDenied = false;
  errorMessage = '';

  modules: string[] = [];
  actionTypes: string[] = Object.keys(ACTION_LABELS);
  roles: string[] = Object.keys(ROLE_LABELS);
  garages: Garage[] = [];

  readonly isSuperAgent = this.authService.hasRole('ROLE_SUPER_AGENT');

  // Filtres
  keyword = '';
  actionType = '';
  module = '';
  role = '';
  successFilter: '' | 'true' | 'false' = '';
  garageId: number | null = null;
  dateFrom = '';
  dateTo = '';
  userFilter: { id: number; label: string } | null = null;
  ipFilter = '';

  selected: ActivityLog | null = null;

  private keyword$ = new Subject<string>();
  private readonly entityNumberCache = new Map<string, string | null>();
  private readonly pendingEntityLookups = new Set<string>();

  ngOnInit() {
    this.keyword$
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(value => {
        this.keyword = value;
        this.page = 1;
        this.loadData();
      });

    this.service.getModules().subscribe({
      next: m => { this.modules = m; this.cdr.markForCheck(); },
      error: () => {},
    });
    this.service.getActionTypes().subscribe({
      next: t => { if (t.length) { this.actionTypes = t; this.cdr.markForCheck(); } },
      error: () => {},
    });
    if (this.isSuperAgent) {
      this.garageService.getAll().subscribe({
        next: data => { this.garages = extractContent<Garage>(data); this.cdr.markForCheck(); },
        error: () => {},
      });
    }

    // Lien direct vers une entrée : /app/admin/activity-logs?id=123
    const id = Number(this.route.snapshot.queryParamMap.get('id'));
    if (id) {
      this.service.getById(id).subscribe({
        next: log => {
          this.selected = log;
          this.resolveEntityNumbers([log]);
          this.cdr.markForCheck();
        },
        error: () => {},
      });
    }

    this.loadData();
  }

  loadData() {
    this.loading = true;
    this.errorMessage = '';
    this.service.search(this.buildFilters()).subscribe({
      next: res => {
        this.logs = this.applyPageResponse<ActivityLog>(res);
        this.accessDenied = false;
        this.loading = false;
        this.resolveEntityNumbers(this.logs);
        this.cdr.markForCheck();
      },
      error: err => {
        this.logs = [];
        this.totalElements = 0;
        this.serverTotalPages = 1;
        this.loading = false;
        if (err?.status === 403) {
          this.accessDenied = true;
        } else {
          this.errorMessage = err?.error?.message || 'Impossible de charger le journal d\'activité.';
        }
        this.cdr.markForCheck();
      },
    });
  }

  private buildFilters(): ActivityLogFilters {
    return {
      page: this.page - 1,
      size: this.pageSize,
      keyword: this.keyword.trim() || undefined,
      actionType: this.actionType || undefined,
      module: this.module || undefined,
      role: this.role || undefined,
      success: this.successFilter === '' ? undefined : this.successFilter === 'true',
      garageId: this.isSuperAgent ? this.garageId : undefined,
      dateFrom: this.dateFrom || undefined,
      dateTo: this.dateTo || undefined,
      userId: this.userFilter?.id,
      ipAddress: this.ipFilter || undefined,
    };
  }

  // ── Interactions filtres ──

  override onSearch(event: Event) {
    this.keyword$.next((event.target as HTMLInputElement).value);
  }

  onFilterChange() {
    this.page = 1;
    this.loadData();
  }

  filterByUser(log: ActivityLog, event?: Event) {
    event?.stopPropagation();
    if (log.userId == null) return;
    this.userFilter = { id: log.userId, label: this.fullName(log) || log.login };
    this.onFilterChange();
  }

  filterByIp(log: ActivityLog, event?: Event) {
    event?.stopPropagation();
    if (!log.ipAddress) return;
    this.ipFilter = log.ipAddress;
    this.onFilterChange();
  }

  clearUserFilter() { this.userFilter = null; this.onFilterChange(); }
  clearIpFilter() { this.ipFilter = ''; this.onFilterChange(); }

  get hasActiveFilters(): boolean {
    return !!(this.keyword || this.actionType || this.module || this.role || this.successFilter
      || this.garageId || this.dateFrom || this.dateTo || this.userFilter || this.ipFilter);
  }

  resetFilters(searchInput?: HTMLInputElement) {
    if (searchInput) searchInput.value = '';
    this.keyword = '';
    this.keyword$.next('');
    this.actionType = '';
    this.module = '';
    this.role = '';
    this.successFilter = '';
    this.garageId = null;
    this.dateFrom = '';
    this.dateTo = '';
    this.userFilter = null;
    this.ipFilter = '';
    this.onFilterChange();
  }

  refresh() {
    this.loadData();
  }

  // ── Détail ──

  openDetail(log: ActivityLog) {
    this.selected = log;
  }

  closeDetail() {
    this.selected = null;
    if (this.route.snapshot.queryParamMap.has('id')) {
      this.router.navigate([], { relativeTo: this.route, queryParams: { id: null }, queryParamsHandling: 'merge', replaceUrl: true });
    }
  }

  // ── Affichage ──

  fullName(log: ActivityLog): string {
    return [log.firstName, log.lastName].filter(Boolean).join(' ');
  }

  initials(log: ActivityLog): string {
    const s = (log.firstName?.[0] ?? '') + (log.lastName?.[0] ?? '');
    return (s || log.login?.[0] || '?').toUpperCase();
  }

  formatDate(ts: string): string {
    if (!ts) return '–';
    // Heure serveur sans fuseau : on l'affiche telle quelle (pas de conversion)
    const m = ts.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/);
    if (m) return `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}:${m[6]}`;
    return new Date(ts).toLocaleString('fr-FR');
  }

  actionLabel(type: string): string { return ACTION_LABELS[type] ?? type; }
  actionClass(type: string): string { return ACTION_CLASSES[type] ?? ACTION_CLASSES['AUTRE']; }
  roleLabel(role: string | null): string { return role ? (ROLE_LABELS[role] ?? role) : '–'; }

  garageName(id: number | null): string {
    if (id == null) return '–';
    const g = this.garages.find(x => x.id === id);
    return g ? (g.nom || g.libelle || `#${id}`) : `#${id}`;
  }

  resolvedNumero(log: ActivityLog): string | null {
    if (log.resourceNumero) return log.resourceNumero;
    if (log.resourceLabel) return log.resourceLabel;
    const target = this.getLookupTarget(log);
    if (!target) return null;
    return this.entityNumberCache.get(target.cacheKey) ?? null;
  }

  resourceDisplay(log: ActivityLog): string {
    const numero = this.resolvedNumero(log);
    if (numero) return numero;
    const target = this.getLookupTarget(log);
    const id = log.resourceId ?? target?.id ?? null;
    return id != null && id !== '' ? `#${id}` : '–';
  }

  descriptionDisplay(log: ActivityLog): string {
    const desc = log.description || '';
    const numero = this.resolvedNumero(log);
    if (!numero || !desc) return desc;

    const target = this.getLookupTarget(log);
    const rawId = log.resourceId ?? target?.id;
    if (rawId == null || rawId === '') return desc;

    const escapedId = String(rawId).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const idPattern = new RegExp(`(?:#|id\\s*[:=#]?\\s*|ID\\s*[:=#]?\\s*)${escapedId}(?![\\d/-])`, 'g');
    return desc.replace(idPattern, numero);
  }

  showNumeroBadge(log: ActivityLog): boolean {
    const numero = this.resolvedNumero(log);
    if (!numero) return false;
    return !this.descriptionDisplay(log).includes(numero);
  }

  private getLookupTarget(log: ActivityLog): { apiSegment: string; id: string; cacheKey: string; rule: EntityLookupRule } | null {
    const uriMatch = (log.uri || '').match(/^\/api\/([a-z0-9-]+)(?:\/(\d+))?/i);
    const uriSegment = uriMatch?.[1]?.toLowerCase() ?? '';
    const uriId = uriMatch?.[2] ?? null;

    const rawResourceId = log.resourceId != null ? String(log.resourceId).trim() : '';
    const id = /^\d+$/.test(rawResourceId) ? rawResourceId : uriId;
    if (!id) return null;

    const normalizedModule = (log.module || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_');

    const rule =
      ENTITY_LOOKUP_RULES.find(r => r.apiSegment === uriSegment) ??
      ENTITY_LOOKUP_RULES.find(r => r.modules.includes(normalizedModule));

    if (!rule) return null;
    return {
      apiSegment: rule.apiSegment,
      id,
      cacheKey: `${rule.apiSegment}:${id}`,
      rule,
    };
  }

  private resolveEntityNumbers(logs: ActivityLog[]): void {
    const tasks: Array<{ cacheKey: string; url: string; rule: EntityLookupRule }> = [];

    for (const log of logs) {
      if (log.resourceNumero || log.resourceLabel) continue;
      const target = this.getLookupTarget(log);
      if (!target) continue;
      if (this.entityNumberCache.has(target.cacheKey) || this.pendingEntityLookups.has(target.cacheKey)) continue;
      this.pendingEntityLookups.add(target.cacheKey);
      tasks.push({
        cacheKey: target.cacheKey,
        url: `${environment.apiUrl}/api/${target.apiSegment}/${target.id}`,
        rule: target.rule,
      });
    }

    if (tasks.length === 0) return;

    forkJoin(
      tasks.map(t =>
        this.http.get<any>(t.url).pipe(
          map(res => ({ cacheKey: t.cacheKey, numero: t.rule.extract(res?.data ?? res) })),
          catchError(() => of({ cacheKey: t.cacheKey, numero: null })),
        ),
      ),
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(results => {
        for (const r of results) {
          this.pendingEntityLookups.delete(r.cacheKey);
          this.entityNumberCache.set(r.cacheKey, r.numero);
        }
        this.cdr.markForCheck();
      });
  }
}
