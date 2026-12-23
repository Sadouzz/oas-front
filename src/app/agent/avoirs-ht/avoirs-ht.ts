import { SkeletonComponent } from '../../shared/components/skeleton/skeleton.component';
import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule, DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subject, Subscription, forkJoin, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, finalize, takeUntil } from 'rxjs/operators';
import {
  AvoirHT,
  AvoirHTCreateRequest,
  AvoirHTService,
  DocumentRetournableResponseDto,
} from './avoir-ht.service';
import { NoteDePrixService } from '../notes-prix/note-de-prix.service';
import { NoteDePrixModel } from '../notes-prix/models/note-de-prix.model';
import { ConfirmationService } from '../../shared/components/confirmation/confirmation.service';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';
import { BasePaginatedComponent } from '../../shared/components/base-paginated.component';
import { AlertComponent } from '../../shared/components/alert/alert.component';
import { PdfLayoutDialogService } from '../../shared/components/pdf-layout-dialog/pdf-layout-dialog.service';
import { PdfViewerService } from '../../shared/components/pdf-viewer/pdf-viewer.service';
import { AuthService } from '../../core/services/auth.service';
import {
  AvoirLigneMainDoeuvreInput,
  AvoirLignePieceInput,
  AvoirUpdateRequest,
  LigneMainDoeuvreRetournableDto,
  LignePieceRetournableDto,
  extractContent,
} from '../../shared/models';
import {
  LucideDownload,
  LucideEye,
  LucideLoader2,
  LucidePencil,
  LucidePlus,
  LucideSearch,
  LucideTrash2,
  LucideX,
} from '@lucide/angular';

export interface PieceRetourHtRow extends LignePieceRetournableDto {
  quantiteSaisie: number;
}

export interface MoRetourHtRow extends LigneMainDoeuvreRetournableDto {
  heuresSaisies: number;
}

@Component({
  selector: 'app-avoirs-ht',
  standalone: true,
  imports: [
    SkeletonComponent,
    CommonModule,
    FormsModule,
    RouterLink,
    DecimalPipe,
    DatePipe,
    PaginationComponent,
    AlertComponent,
    LucideSearch,
    LucidePlus,
    LucideTrash2,
    LucideX,
    LucideDownload,
    LucideEye,
    LucideLoader2,
    LucidePencil,
  ],
  templateUrl: './avoirs-ht.html',
})
export class AvoirsHt extends BasePaginatedComponent implements OnInit, OnDestroy {
  private authService = inject(AuthService);
  canUse(action: string): boolean { return this.authService.hasPermission('CREDIT_HT_' + action); }
  private confirmation = inject(ConfirmationService);
  private cdr = inject(ChangeDetectorRef);
  private service = inject(AvoirHTService);
  private noteDePrixService = inject(NoteDePrixService);
  private route = inject(ActivatedRoute);
  private pdfLayoutDialog = inject(PdfLayoutDialogService);
  private pdfViewer = inject(PdfViewerService);

  avoirs: AvoirHT[] = [];
  filtered: AvoirHT[] = [];
  loading = true;
  saving = false;
  selectedAvoir: AvoirHT | null = null;
  detailLoading = false;
  showCreateModal = false;
  showDetailModal = false;
  /** Avoir en cours de modification (null = création). */
  editingAvoir: AvoirHT | null = null;

  // Sélection Note de prix & lignes retournables
  noteSearch = '';
  noteCandidates: NoteDePrixModel[] = [];
  loadingNotes = false;
  retournablesCtx: DocumentRetournableResponseDto | null = null;
  loadingRetournables = false;
  pieceRows: PieceRetourHtRow[] = [];
  moRows: MoRetourHtRow[] = [];
  kilometrageInput: number | null = null;
  remarqueInput = '';
  modalError = '';

  successMessage = '';
  errorMessage = '';

  private noteSearch$ = new Subject<string>();
  private destroy$ = new Subject<void>();
  private loadSub?: Subscription;
  private retSub?: Subscription;

  ngOnInit(): void {
    this.noteSearch$.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      takeUntil(this.destroy$)
    ).subscribe(kw => this.loadNoteCandidates(kw));

    this.loadData();

    this.route.queryParams.pipe(takeUntil(this.destroy$)).subscribe(params => {
      const noteDePrixId = Number(params['noteDePrixId']);
      if (params['action'] === 'new' || noteDePrixId > 0) {
        this.openCreate(noteDePrixId > 0 ? noteDePrixId : undefined);
      }
      const detailId = Number(params['detailId']);
      if (detailId > 0) {
        this.openDetailById(detailId);
      }
    });
  }

  ngOnDestroy(): void {
    this.loadSub?.unsubscribe();
    this.retSub?.unsubscribe();
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadData(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.cdr.markForCheck();
    this.loadSub?.unsubscribe();
    this.loadSub = this.service.getAll(this.getPageParams()).pipe(
      finalize(() => {
        this.loading = false;
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: d => {
        const arr = this.applyPageResponse<AvoirHT>(d);
        this.avoirs = arr.sort((a, b) => b.id - a.id);
        this.applyFilter();
        this.cdr.markForCheck();
      },
      error: () => {
        this.errorMessage = 'Erreur lors du chargement des avoirs HT.';
        this.cdr.markForCheck();
      },
    });
  }

  applyFilter(): void {
    let data = this.avoirs;
    if (this.searchTerm) {
      const kw = this.searchTerm;
      data = data.filter(a =>
        (a.numero ?? '').toLowerCase().includes(kw) ||
        (a.noteDePrixNumero ?? '').toLowerCase().includes(kw) ||
        (a.clientNom ?? '').toLowerCase().includes(kw) ||
        (a.immatriculation ?? '').toLowerCase().includes(kw)
      );
    }
    this.filtered = data;
  }

  get paged(): AvoirHT[] {
    return this.filtered;
  }

  // ─── Création rattachée à une Note de prix ───────────────

  openCreate(noteDePrixId?: number): void {
    this.editingAvoir = null;
    this.modalError = '';
    this.remarqueInput = '';
    this.kilometrageInput = null;
    this.retournablesCtx = null;
    this.pieceRows = [];
    this.moRows = [];
    this.noteSearch = '';
    this.showCreateModal = true;
    this.cdr.markForCheck();

    if (noteDePrixId && noteDePrixId > 0) {
      this.selectNoteById(noteDePrixId);
    } else {
      this.loadNoteCandidates('');
    }
  }

  closeCreate(): void {
    if (this.saving) return;
    this.showCreateModal = false;
    this.editingAvoir = null;
    this.modalError = '';
  }

  // ─── Modification : ajout / retrait / quantités de pièces et main-d'œuvre ───

  openEdit(a: AvoirHT): void {
    const docId = a.noteDePrixId;
    if (!docId) {
      this.errorMessage = `L'avoir ${a.numero} n'est rattaché à aucun document d'origine : modification impossible.`;
      this.cdr.markForCheck();
      return;
    }
    if (this.showDetailModal) this.closeDetail();
    this.editingAvoir = a;
    this.modalError = '';
    this.remarqueInput = a.remarque ?? '';
    this.kilometrageInput = a.kilometrage ?? null;
    this.retournablesCtx = null;
    this.pieceRows = [];
    this.moRows = [];
    this.showCreateModal = true;
    this.loadingRetournables = true;
    this.cdr.markForCheck();

    this.retSub?.unsubscribe();
    this.retSub = forkJoin({
      avoir: this.service.getById(a.id),
      // L'avoir édité est exclu : « Restante » inclut donc ses propres quantités.
      ctx: this.service.getRetournables(docId, a.id),
    }).pipe(
      finalize(() => {
        this.loadingRetournables = false;
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: ({ avoir, ctx }) => {
        this.editingAvoir = avoir;
        this.retournablesCtx = ctx;
        this.remarqueInput = avoir.remarque ?? '';
        this.kilometrageInput = avoir.kilometrage ?? ctx.kilometrage ?? null;
        this.pieceRows = (ctx.lignesPieces ?? []).map(l => ({ ...l, quantiteSaisie: 0 }));
        this.moRows = (ctx.lignesMainDoeuvres ?? []).map(l => ({ ...l, heuresSaisies: 0 }));

        for (const lp of avoir.lignesPieces ?? []) {
          const row = this.pieceRows.find(r => lp.ligneSourceId != null
            ? r.ligneSourceId === lp.ligneSourceId
            : lp.pieceId != null && r.pieceId === lp.pieceId);
          if (row) row.quantiteSaisie += Number(lp.quantite) || 0;
        }
        for (const lm of avoir.lignesMainDoeuvres ?? []) {
          const row = this.moRows.find(r => lm.ligneSourceId != null
            ? r.ligneSourceId === lm.ligneSourceId
            : lm.mainDoeuvreId != null && r.mainDoeuvreId === lm.mainDoeuvreId);
          if (row) row.heuresSaisies += Number(lm.nbreHeure) || 0;
        }
        this.cdr.markForCheck();
      },
      error: err => {
        this.modalError = err?.error?.message || "Impossible de charger l'avoir à modifier.";
        this.cdr.markForCheck();
      },
    });
  }

  onNoteSearchInput(value: string): void {
    this.noteSearch = value;
    this.noteSearch$.next(value);
  }

  loadNoteCandidates(keyword: string): void {
    this.loadingNotes = true;
    this.cdr.markForCheck();
    const params: any = { page: 0, size: 20 };
    if (keyword.trim()) params.keyword = keyword.trim();
    this.noteDePrixService.getAll(params).pipe(
      catchError(() => of([])),
      finalize(() => {
        this.loadingNotes = false;
        this.cdr.markForCheck();
      })
    ).subscribe(res => {
      this.noteCandidates = extractContent<NoteDePrixModel>(res);
      this.cdr.markForCheck();
    });
  }

  selectNoteById(noteDePrixId: number): void {
    this.loadingRetournables = true;
    this.modalError = '';
    this.retournablesCtx = null;
    this.pieceRows = [];
    this.moRows = [];
    this.cdr.markForCheck();

    this.retSub?.unsubscribe();
    this.retSub = this.service.getRetournables(noteDePrixId).pipe(
      finalize(() => {
        this.loadingRetournables = false;
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: ctx => {
        this.retournablesCtx = ctx;
        this.kilometrageInput = ctx.kilometrage ?? null;
        this.pieceRows = (ctx.lignesPieces ?? []).map(l => ({ ...l, quantiteSaisie: 0 }));
        this.moRows = (ctx.lignesMainDoeuvres ?? []).map(l => ({ ...l, heuresSaisies: 0 }));
        this.cdr.markForCheck();
      },
      error: err => {
        this.modalError = err?.error?.message || 'Impossible de charger les lignes retournables de cette note de prix.';
        this.loadNoteCandidates(this.noteSearch);
        this.cdr.markForCheck();
      },
    });
  }

  resetSelectedNote(): void {
    this.retournablesCtx = null;
    this.pieceRows = [];
    this.moRows = [];
    this.modalError = '';
    if (this.noteCandidates.length === 0) {
      this.loadNoteCandidates(this.noteSearch);
    }
    this.cdr.markForCheck();
  }

  clampPieceQty(row: PieceRetourHtRow): void {
    const val = Number(row.quantiteSaisie);
    if (!Number.isFinite(val) || val < 0) {
      row.quantiteSaisie = 0;
    } else if (val > row.quantiteRestante) {
      row.quantiteSaisie = row.quantiteRestante;
    }
  }

  clampMoHours(row: MoRetourHtRow): void {
    const val = Number(row.heuresSaisies);
    if (!Number.isFinite(val) || val < 0) {
      row.heuresSaisies = 0;
    } else if (val > row.nbreHeureRestant) {
      row.heuresSaisies = row.nbreHeureRestant;
    }
  }

  setMaxPiece(row: PieceRetourHtRow): void {
    if (row.quantiteRestante > 0) row.quantiteSaisie = row.quantiteRestante;
  }

  setMaxMo(row: MoRetourHtRow): void {
    if (row.nbreHeureRestant > 0) row.heuresSaisies = row.nbreHeureRestant;
  }

  // ─── Aperçu temps réel (Avoir HT = piecesNet + moNet) ────

  get previewPiecesNet(): number {
    return this.pieceRows.reduce((sum, l) => {
      const q = Number(l.quantiteSaisie) || 0;
      if (q <= 0) return sum;
      const brut = q * (Number(l.prixUnitaire) || 0);
      return sum + Math.round(brut * (100 - (l.tauxRemise || 0))) / 100;
    }, 0);
  }

  get previewMoNet(): number {
    return this.moRows.reduce((sum, l) => {
      const h = Number(l.heuresSaisies) || 0;
      if (h <= 0) return sum;
      const brut = h * (Number(l.tarifHoraire) || 0);
      return sum + Math.round(brut * (100 - (l.tauxRemise || 0))) / 100;
    }, 0);
  }

  get previewTotalHT(): number {
    return this.previewPiecesNet + this.previewMoNet;
  }

  get hasSelectedReturnLines(): boolean {
    return this.pieceRows.some(r => (Number(r.quantiteSaisie) || 0) > 0)
      || this.moRows.some(r => (Number(r.heuresSaisies) || 0) > 0);
  }

  save(): void {
    const ctx = this.retournablesCtx;
    if (!ctx) {
      this.modalError = 'Veuillez sélectionner une note de prix.';
      return;
    }

    const lignesPieces: AvoirLignePieceInput[] = [];
    for (const r of this.pieceRows) {
      const q = Number(r.quantiteSaisie) || 0;
      if (q > 0) {
        if (q > r.quantiteRestante) {
          this.modalError = `La quantité à retourner pour "${r.designationPiece || 'Pièce'}" dépasse le maximum autorisé (${r.quantiteRestante}).`;
          return;
        }
        lignesPieces.push({ ligneSourceId: r.ligneSourceId, quantite: q });
      }
    }

    const lignesMainDoeuvres: AvoirLigneMainDoeuvreInput[] = [];
    for (const m of this.moRows) {
      const h = Number(m.heuresSaisies) || 0;
      if (h > 0) {
        if (h > m.nbreHeureRestant) {
          this.modalError = `Les heures à retourner pour "${m.descriptionMainDoeuvre || "Main-d'œuvre"}" dépassent le maximum autorisé (${m.nbreHeureRestant}).`;
          return;
        }
        lignesMainDoeuvres.push({ ligneSourceId: m.ligneSourceId, nbreHeure: h });
      }
    }

    if (lignesPieces.length === 0 && lignesMainDoeuvres.length === 0) {
      this.modalError = this.editingAvoir
        ? "Un avoir doit garder au moins une ligne. Pour tout retirer, supprimez l'avoir."
        : 'Veuillez saisir au moins une quantité ou heure à retourner (> 0).';
      return;
    }

    if (this.editingAvoir) {
      const editing = this.editingAvoir;
      const update: AvoirUpdateRequest = {
        kilometrage: this.kilometrageInput,
        remarque: this.remarqueInput.trim(),
        lignesPieces,
        lignesMainDoeuvres,
      };
      this.saving = true;
      this.modalError = '';
      this.cdr.markForCheck();
      this.service.update(editing.id, update).pipe(
        finalize(() => {
          this.saving = false;
          this.cdr.markForCheck();
        })
      ).subscribe({
        next: updated => {
          this.showCreateModal = false;
          this.editingAvoir = null;
          this.showSuccess(`Avoir ${updated.numero || editing.numero} modifié ! Stock et reste à payer mis à jour.`);
          this.load();
        },
        error: (err: any) => {
          const msg = err?.error?.message ?? (typeof err?.error === 'string' ? err.error : '');
          this.modalError = msg || "Erreur lors de la modification de l'avoir.";
          this.cdr.markForCheck();
        },
      });
      return;
    }

    const payload: AvoirHTCreateRequest = {
      noteDePrixId: ctx.documentId,
      kilometrage: this.kilometrageInput,
      remarque: this.remarqueInput.trim() || null,
      lignesPieces,
      lignesMainDoeuvres,
    };

    this.saving = true;
    this.modalError = '';
    this.cdr.markForCheck();

    this.service.create(payload).pipe(
      finalize(() => {
        this.saving = false;
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: created => {
        this.showCreateModal = false;
        this.showSuccess(`Avoir note de prix ${created.numero || ''} créé sur ${ctx.numero} ! Stock et reste à payer mis à jour.`);
        this.load();
      },
      error: (err: any) => {
        const msg = err?.error?.message ?? (typeof err?.error === 'string' ? err.error : '');
        this.modalError = msg || "Erreur lors de la création de l'avoir HT.";
        this.cdr.markForCheck();
      },
    });
  }

  // ─── Détail / PDF / Suppression ──────────────────────────

  openDetail(a: AvoirHT): void {
    this.selectedAvoir = a;
    this.showDetailModal = true;
    this.detailLoading = true;
    this.cdr.markForCheck();
    this.service.getById(a.id).pipe(
      finalize(() => {
        this.detailLoading = false;
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: detail => {
        if (this.selectedAvoir?.id === a.id) this.selectedAvoir = detail;
      },
      error: () => undefined,
    });
  }

  openDetailById(id: number): void {
    this.showDetailModal = true;
    this.detailLoading = true;
    this.selectedAvoir = {
      id,
      numero: 'Chargement…',
      dateCreation: '',
      montantHT: 0,
      montantTotal: 0,
      agentNom: null,
      remarque: null,
      kilometrage: null,
      clientId: null,
      clientNom: null,
      vehiculeId: null,
      immatriculation: null,
      marque: null,
      modele: null,
      annee: null,
      numeroBonDeCommande: null,
      lignesPieces: [],
      lignesMainDoeuvres: [],
    };
    this.cdr.markForCheck();
    this.service.getById(id).pipe(
      finalize(() => {
        this.detailLoading = false;
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: detail => {
        if (this.selectedAvoir?.id === id) this.selectedAvoir = detail;
      },
      error: err => {
        this.showDetailModal = false;
        this.selectedAvoir = null;
        this.errorMessage = err?.error?.message || 'Impossible de charger le détail de cet avoir HT.';
      },
    });
  }

  closeDetail(): void {
    this.showDetailModal = false;
    this.selectedAvoir = null;
    this.detailLoading = false;
  }

  async downloadPdf(a: AvoirHT): Promise<void> {
    const layoutKey = await this.pdfLayoutDialog.chooseLayout();
    if (!layoutKey) return;
    this.service.downloadPdf(a.id, layoutKey).subscribe({
      next: blob => {
        void this.pdfViewer.openBlob(blob, {
          title: `Avoir HT ${a.numero || a.id}`,
          fileName: `AvoirHT_${a.numero || a.id}_${layoutKey === 'AVEC_ENTETE' ? 'avec-entete' : 'sans-entete'}.pdf`,
        });
      },
      error: () => {
        this.errorMessage = 'Erreur lors du téléchargement du PDF.';
        this.cdr.markForCheck();
      },
    });
  }

  async deleteAvoir(a: AvoirHT): Promise<void> {
    const ok = await this.confirmation.confirm(
      `Supprimer l'avoir ${a.numero} ? Les entrées en stock et le reste à payer de la note de prix associée seront recalculés.`,
      { title: "Supprimer l'avoir HT", confirmLabel: 'Supprimer', danger: true }
    );
    if (!ok) return;
    this.service.delete(a.id).subscribe({
      next: () => {
        this.showSuccess(`Avoir ${a.numero} supprimé.`);
        if (this.selectedAvoir?.id === a.id) this.closeDetail();
        this.load();
      },
      error: (err: any) => {
        this.errorMessage = err?.error?.message || 'Erreur lors de la suppression (vérifiez si la note de prix est déjà validée ou le stock insuffisant).';
        this.cdr.markForCheck();
      },
    });
  }

  private showSuccess(msg: string): void {
    this.successMessage = msg;
    this.errorMessage = '';
    setTimeout(() => {
      this.successMessage = '';
      this.cdr.markForCheck();
    }, 4500);
  }
}
