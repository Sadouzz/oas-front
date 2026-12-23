import { SkeletonComponent } from '../../shared/components/skeleton/skeleton.component';
import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, ChangeDetectorRef, NgZone } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AlertComponent } from '../../shared/components/alert/alert.component';
import { BasePaginatedComponent } from '../../shared/components/base-paginated.component';
import { extractContent } from '../../shared/models/api-response.model';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';
import { SearchableSelectComponent } from '../../shared/components/searchable-select/searchable-select.component';
import { LucideEye, LucidePlus, LucideDownload, LucideSearch, LucideX } from '@lucide/angular';
import { AuthService } from '../../core/services/auth.service';
import { OrdreReparationService } from '../ordres-reparation/ordre-reparation.service';
import { BonDeLivraison, BonDeLivraisonOrdreContext, BonDeLivraisonService, BonDeSortieDisponible } from './bon-de-livraison.service';
import { FACTURE_MODES_PAIEMENT, FactureModePaiement } from '../factures/models/facture-mode-paiement';
import { PdfLayoutDialogService } from '../../shared/components/pdf-layout-dialog/pdf-layout-dialog.service';
import { PdfViewerService } from '../../shared/components/pdf-viewer/pdf-viewer.service';
import { FiscalConfigurationService } from '../gestion-tva/fiscal-configuration.service';

@Component({
  selector: 'app-bons-livraison', standalone: true,
  imports: [SkeletonComponent, CommonModule, FormsModule, AlertComponent, PaginationComponent, SearchableSelectComponent,
    LucideEye, LucidePlus, LucideDownload, LucideSearch, LucideX],
  templateUrl: './bons-livraison.component.html',
})
export class BonsLivraisonComponent extends BasePaginatedComponent implements OnInit {
  canUse(action: string): boolean {
    return this.authService.hasPermission('DELIVERY_NOTE_' + action);
  }

  private api = inject(BonDeLivraisonService);
  private orApi = inject(OrdreReparationService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private authService = inject(AuthService);
  private pdfLayoutDialog = inject(PdfLayoutDialogService);
  private pdfViewer = inject(PdfViewerService);
  private fiscalConfigurationService = inject(FiscalConfigurationService);
  private cdr = inject(ChangeDetectorRef);
  private ngZone = inject(NgZone);
  bons: BonDeLivraison[] = [];
  conversionFilter: '' | 'A_CONVERTIR' | 'CONVERTI' = '';
  ordres: any[] = [];
  ordresPage = 0;
  ordresTotal = 0;
  ordresKeyword = '';
  ordresError = '';
  bonsSortie: BonDeSortieDisponible[] = [];
  contexteOrdre: BonDeLivraisonOrdreContext | null = null;
  ordreId: number | null = null;
  selectedBon: BonDeLivraison | null = null;
  remarque = '';
  appliquerTVA = true;
  loading = false;
  loadingOrdres = false;
  loadingBs = false;
  saving = false;
  loadingDetail = false;
  actionLoading = false;
  showCreateModal = false;
  showDetailModal = false;
  showInvoiceModal = false;
  invoiceModePaiement: FactureModePaiement = 'ESPECE_TTC';
  invoiceBonId: number | null = null;
  invoiceBonNumero = '';
  readonly invoiceModesPaiement = FACTURE_MODES_PAIEMENT;
  timbreFiscalRate = 1;
  successMessage = '';
  errorMessage = '';
  modalError = '';
  private ordresSearchTimer?: ReturnType<typeof setTimeout>;
  private ordresLoadVersion = 0;
  private contexteLoadVersion = 0;
  private ordreParContexte: any | null = null;

  get canCreate(): boolean {
    return this.canUse('CREATE');
  }

  ngOnInit(): void {
    this.loadData();
    this.fiscalConfigurationService.getCurrent().subscribe({
      next: config => {
        if (config?.timbreFiscalRate != null) {
          this.timbreFiscalRate = config.timbreFiscalRate;
          this.cdr.markForCheck();
        }
      },
      error: () => {},
    });
    this.route.queryParams.subscribe(params => {
      const ordreId = Number(params['ordreId']);
      if (ordreId > 0) {
        this.openCreate(ordreId);
      }
      const detailId = Number(params['detailId'] ?? params['blId']);
      if (detailId > 0 && this.selectedBon?.id !== detailId) {
        this.openDetailById(detailId);
      }
    });
  }

  loadData(): void {
    this.loading = true;
    this.errorMessage = '';
    this.cdr.markForCheck();
    this.api.list({ ...this.getPageParams(), conversionStatus: this.conversionFilter || undefined }).subscribe({
      next: (response: any) => {
        this.ngZone.run(() => {
          try {
            const list = this.applyPageResponse<BonDeLivraison>(response);
            this.bons = Array.isArray(list) ? list : [];
          } catch (e) {
            console.error('Erreur extraction bons de livraison:', e);
            this.bons = extractContent<BonDeLivraison>(response);
            this.totalElements = this.bons.length;
            this.serverTotalPages = Math.ceil(this.totalElements / this.pageSize) || 1;
          }
          this.loading = false;
          this.cdr.detectChanges();
        });
      },
      error: (err: any) => {
        this.ngZone.run(() => {
          this.bons = [];
          this.totalElements = 0;
          this.serverTotalPages = 1;
          this.errorMessage = err?.error?.message || 'Impossible de charger les bons de livraison.';
          this.loading = false;
          this.cdr.detectChanges();
        });
      }
    });
  }

  setConversionFilter(filter: '' | 'A_CONVERTIR' | 'CONVERTI'): void {
    if (this.conversionFilter === filter) return;
    this.conversionFilter = filter;
    this.page = 1;
    this.loadData();
  }

  formatOrdre = (ordre: any): string => `${ordre.numero || 'OR'} · ${ordre.vehicule?.immatriculation || ordre.vehiculeImmatriculation || 'Véhicule'}`;
  get selectedOrdreLabel(): string {
    const ordre = this.ordres.find(o => Number(o.id) === Number(this.ordreId));
    return ordre ? this.formatOrdre(ordre) : `OR #${this.ordreId}`;
  }

  private loadOrdres(keyword: string, page: number, append = false): void {
    const requestVersion = ++this.ordresLoadVersion;
    this.loadingOrdres = true;
    this.ordresError = '';
    this.cdr.markForCheck();
    this.orApi.getAll({ page, size: 20, search: keyword || undefined }).subscribe({
      next: response => {
        if (requestVersion !== this.ordresLoadVersion) return;
        this.ngZone.run(() => {
          const data = response?.content ?? response?.data?.content ?? [];
          this.ordres = append ? [...this.ordres, ...data] : data;
          if (this.ordreId && this.ordreParContexte && Number(this.ordreParContexte.id) === Number(this.ordreId)
              && !this.ordres.some(o => Number(o.id) === Number(this.ordreId))) {
            this.ordres.unshift(this.ordreParContexte);
          }
          this.ordresPage = page;
          this.ordresTotal = response?.totalElements ?? response?.data?.totalElements ?? this.ordres.length;
          this.loadingOrdres = false;
          this.cdr.detectChanges();
        });
      },
      error: err => {
        if (requestVersion !== this.ordresLoadVersion) return;
        this.ngZone.run(() => {
          this.ordresError = err?.error?.message || 'Impossible de charger les ordres de réparation.';
          this.loadingOrdres = false;
          this.cdr.detectChanges();
        });
      }
    });
  }

  onOrdreSearch(term: string): void {
    clearTimeout(this.ordresSearchTimer);
    this.ordresSearchTimer = setTimeout(() => {
      this.ordresKeyword = term.trim();
      this.loadOrdres(this.ordresKeyword, 0);
    }, 300);
  }

  loadMoreOrdres(): void {
    if (this.loadingOrdres || this.ordres.length >= this.ordresTotal) return;
    this.loadOrdres(this.ordresKeyword, this.ordresPage + 1, true);
  }

  openCreate(ordreId?: number): void {
    clearTimeout(this.ordresSearchTimer);
    this.ordreId = ordreId ?? null; this.contexteOrdre = null; this.bonsSortie = [];
    this.remarque = ''; this.appliquerTVA = true; this.modalError = ''; this.showCreateModal = true;
    this.ordreParContexte = null;
    this.ordresKeyword = '';
    this.loadOrdres('', 0);
    if (ordreId) {
      this.orApi.getById(ordreId).subscribe({
        next: ordre => {
          if (Number(this.ordreId) !== Number(ordre.id)) return;
          this.ordreParContexte = ordre;
          this.ordres = [ordre, ...this.ordres.filter(o => Number(o.id) !== Number(ordre.id))];
          this.ordresTotal = Math.max(this.ordresTotal, this.ordres.length);
        }
      });
    }
    if (this.ordreId) this.onOrderChange(this.ordreId);
  }
  closeCreate(): void {
    if (this.saving) return;
    clearTimeout(this.ordresSearchTimer);
    this.showCreateModal = false;
    this.modalError = '';
  }
  onOrderChange(id: number | null): void {
    this.ordreId = id; this.contexteOrdre = null; this.bonsSortie = []; this.modalError = '';
    const loadVersion = ++this.contexteLoadVersion;
    if (!id) {
      this.cdr.markForCheck();
      return;
    }
    this.loadingBs = true;
    this.cdr.markForCheck();
    this.api.getContexteOrdre(id).subscribe({
      next: contexte => {
        if (loadVersion !== this.contexteLoadVersion) return;
        this.ngZone.run(() => {
          this.contexteOrdre = contexte;
          this.bonsSortie = contexte?.bonsDeSortieValides ?? [];
          this.appliquerTVA = contexte?.tvaApplicable ?? true;
          this.loadingBs = false;
          this.cdr.detectChanges();
        });
      },
      error: err => {
        if (loadVersion !== this.contexteLoadVersion) return;
        this.ngZone.run(() => {
          this.modalError = err?.error?.message || 'Impossible de charger le contexte de livraison de cet ordre.';
          this.loadingBs = false;
          this.cdr.detectChanges();
        });
      }
    });
  }
  create(): void {
    if (!this.ordreId || !this.bonsSortie.length || this.contexteOrdre?.bonDeLivraison || this.saving) return;
    this.saving = true; this.modalError = '';
    this.cdr.markForCheck();
    this.api.create({ ordreReparationId: this.ordreId, appliquerTVA: this.appliquerTVA, remarque: this.remarque || undefined }).subscribe({
      next: () => {
        this.ngZone.run(() => {
          this.saving = false;
          this.showCreateModal = false;
          this.successMessage = 'Bon de livraison créé.';
          this.page = 1;
          this.loadData();
          this.cdr.detectChanges();
        });
      },
      error: err => {
        this.ngZone.run(() => {
          this.saving = false;
          this.modalError = err?.error?.message || 'La création du bon de livraison a échoué.';
          this.cdr.detectChanges();
        });
      }
    });
  }
  convertirFactureDuContexte(): void {
    const bon = this.contexteOrdre?.bonDeLivraison;
    if (!bon || bon.factureId || bon.noteDePrixId || this.actionLoading) return;
    this.openInvoiceModal(bon.id, bon.numero, bon.tvaApplicable ?? this.contexteOrdre?.tvaApplicable);
  }
  openDetailById(id: number): void {
    const placeholder: BonDeLivraison = {
      id,
      numero: 'Chargement…',
      dateCreation: '',
      ordreReparationId: 0,
      ordreReparationNumero: '',
      clientId: 0,
      clientNom: '',
      vehiculeId: 0,
      immatriculation: '',
      tvaApplicable: true,
      montantHT: 0,
      montantTVA: 0,
      montantTTC: 0,
      bonsDeSortieIds: [],
      bonsDeSortieReferences: []
    };
    this.openDetail(placeholder);
  }

  openDetail(bon: BonDeLivraison): void {
    this.selectedBon = bon;
    this.errorMessage = '';
    this.loadingDetail = true;
    this.showDetailModal = true;
    this.cdr.markForCheck();
    this.api.getById(bon.id).subscribe({
      next: detail => {
        this.ngZone.run(() => {
          if (this.selectedBon?.id === bon.id) this.selectedBon = detail;
          this.loadingDetail = false;
          this.cdr.detectChanges();
        });
      },
      error: err => {
        this.ngZone.run(() => {
          this.loadingDetail = false;
          this.errorMessage = err?.error?.message || 'Impossible de charger le détail du bon de livraison.';
          this.cdr.detectChanges();
        });
      }
    });
  }
  closeDetail(): void { this.showDetailModal = false; this.selectedBon = null; this.errorMessage = ''; this.loadingDetail = false; }

  /** Ouvre la facture ou la note de prix issue de la conversion du BL (détail ouvert via ?detailId=). */
  ouvrirDocumentLie(type: 'facture' | 'note', id: number | null | undefined): void {
    if (!id) return;
    this.closeDetail();
    void this.router.navigate([type === 'facture' ? '/app/factures' : '/app/notes-prix'], { queryParams: { detailId: id } });
  }
  openInvoiceModal(id: number, numero: string, tvaApplicable?: boolean | null): void {
    if (this.actionLoading) return;
    this.invoiceBonId = id;
    this.invoiceBonNumero = numero;
    this.invoiceModePaiement = tvaApplicable === false ? 'ESPECE_HT' : 'ESPECE_TTC';
    this.modalError = '';
    this.showInvoiceModal = true;
  }
  closeInvoiceModal(): void {
    if (this.actionLoading) return;
    this.showInvoiceModal = false;
    this.invoiceBonId = null;
    this.invoiceBonNumero = '';
    this.modalError = '';
  }
  createInvoiceFromBon(): void {
    if (this.invoiceBonId == null || this.actionLoading) return;
    const ordreId = Number(this.selectedBon?.ordreReparationId || this.ordreId) || null;
    this.actionLoading = true;
    this.modalError = '';
    this.cdr.markForCheck();
    this.api.convertirFacture(this.invoiceBonId, this.invoiceModePaiement).subscribe({
      next: result => {
        this.ngZone.run(() => {
          this.actionLoading = false;
          this.showInvoiceModal = false;
          const message = `Facture ${result?.numero || ''} créée depuis le bon ${this.invoiceBonNumero}.`.trim();
          this.invoiceBonId = null;
          this.invoiceBonNumero = '';
          if (ordreId && this.naviguerVersPaiementOr(ordreId, message)) return;
          this.successMessage = message;
          if (this.ordreId) this.onOrderChange(this.ordreId);
          this.loadData();
          if (this.selectedBon) this.selectedBon = { ...this.selectedBon, factureId: result?.id, factureNumero: result?.numero };
          this.cdr.detectChanges();
        });
      },
      error: err => {
        this.ngZone.run(() => {
          this.actionLoading = false;
          this.modalError = err?.error?.message || 'La création de la facture a échoué.';
          this.cdr.detectChanges();
        });
      }
    });
  }
  convertFacture(bon: BonDeLivraison): void {
    if (bon.factureId || bon.factureNumero || bon.noteDePrixId || bon.noteDePrixNumero) return;
    this.openInvoiceModal(bon.id, bon.numero, bon.tvaApplicable);
  }
  convertNote(bon: BonDeLivraison): void {
    if (bon.factureId || bon.factureNumero || bon.noteDePrixId || bon.noteDePrixNumero) return;
    if (this.actionLoading) return; this.actionLoading = true; this.errorMessage = '';
    const ordreId = Number(bon.ordreReparationId || this.ordreId) || null;
    this.api.convertirNote(bon.id).subscribe({
      next: result => {
        const message = `Note de prix ${result?.numero || ''} créée depuis le bon de livraison.`.trim();
        if (ordreId && this.naviguerVersPaiementOr(ordreId, message)) return;
        this.afterAction(message, { noteDePrixId: result?.id, noteDePrixNumero: result?.numero });
      },
      error: err => { this.actionLoading = false; this.errorMessage = err?.error?.message || 'La conversion en note de prix a échoué.'; }
    });
  }
  private naviguerVersPaiementOr(ordreId: number, conversionMessage: string): boolean {
    if (!Number.isInteger(ordreId) || ordreId <= 0) return false;
    void this.router.navigate(['/app/ordres-reparation', ordreId, 'facturation'], {
      state: { conversionMessage }
    });
    return true;
  }
  private afterAction(message: string, update: Partial<BonDeLivraison>): void {
    this.ngZone.run(() => {
      this.actionLoading = false;
      this.successMessage = message;
      this.loadData();
      if (this.selectedBon) this.selectedBon = { ...this.selectedBon, ...update };
      this.cdr.detectChanges();
    });
  }
  async print(bon: BonDeLivraison): Promise<void> {
    const layoutKey = await this.pdfLayoutDialog.chooseLayout();
    if (!layoutKey) return;
    this.api.pdf(bon.id, layoutKey).subscribe({ next: blob => {
      void this.pdfViewer.openBlob(blob, {
        title: `Bon de livraison ${bon.numero || '#' + bon.id}`,
        fileName: `${bon.numero}-${layoutKey === 'AVEC_ENTETE' ? 'avec-entete' : 'sans-entete'}.pdf`,
      });
    }, error: () => this.errorMessage = 'Le PDF du bon de livraison ne peut pas être généré.' });
  }
}
