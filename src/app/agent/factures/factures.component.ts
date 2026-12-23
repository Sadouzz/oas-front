import { SkeletonComponent } from '../../shared/components/skeleton/skeleton.component';
import { DocumentWhatsappComponent } from '../../shared/components/document-whatsapp.component';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmationService } from '../../shared/components/confirmation/confirmation.service';
import { Component, inject, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CommonModule, NgClass } from '@angular/common';
import { catchError, finalize, of, Subscription } from 'rxjs';
import { FactureService } from './facture.service';
import { RecuService } from '../gestion-recu/recu.service';
import { AvoirTTC, AvoirTTCService } from '../avoirs-ttc/avoir-ttc.service';
import { FactureDetailsViewModel, FactureListModel, FactureModel } from './models/facture.model';
import { ClientService } from '../clients/client.service';
import { LucideSearch, LucidePlus, LucideX, LucideDownload, LucideEye, LucideBadgeCheck } from '@lucide/angular';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';
import { BasePaginatedComponent } from '../../shared/components/base-paginated.component';
import { extractContent } from '../../shared/models';
import { modePaiementRecu } from './models/facture-mode-paiement';
import { PdfLayoutDialogService } from '../../shared/components/pdf-layout-dialog/pdf-layout-dialog.service';
import { PdfViewerService } from '../../shared/components/pdf-viewer/pdf-viewer.service';
import {
  EnrichableLignePiece,
  PieceLigneType,
  pieceTypeBadgeClass,
  resolvePieceDesignation,
  resolvePieceType,
} from '../../shared/utils/piece-ligne.util';

@Component({
  selector: 'app-factures',
  standalone: true,
  imports: [SkeletonComponent, DocumentWhatsappComponent, CommonModule, FormsModule, RouterLink, NgClass, PaginationComponent, LucideSearch, LucidePlus, LucideX, LucideDownload, LucideEye, LucideBadgeCheck],
  templateUrl: './factures.component.html',
})
export class FacturesComponent extends BasePaginatedComponent implements OnInit, OnDestroy {
  canUse(action: string): boolean {
    return this.permissionAuth.hasPermission('INVOICE_' + action);
  }

  private readonly permissionAuth = inject(AuthService);
  private confirmation = inject(ConfirmationService);

  private cdr = inject(ChangeDetectorRef);
  private service = inject(FactureService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private clientService = inject(ClientService);
  private recuService = inject(RecuService);
  private avoirTtcService = inject(AvoirTTCService);
  private pdfLayoutDialog = inject(PdfLayoutDialogService);
  private pdfViewer = inject(PdfViewerService);

  factures: FactureListModel[] = [];
  filtered: FactureListModel[] = [];
  loading = true;
  selectedFacture: FactureDetailsViewModel | null = null;
  selectedFactureLoading = false;
  factureAvoirs: AvoirTTC[] = [];
  loadingFactureAvoirs = false;

  showPayModal = false;
  factureToPay: FactureListModel | null = null;
  payMontant = 0;
  payMethode = 'ESPECE';
  paySaving = false;
  walletBalance: number | null = null;
  walletLoadError = false;
  paymentHistory: FactureModel['recus'] = [];
  paymentHistoryLoading = false;
  paymentHistoryError = false;


  get payMaxMontant(): number {
    if (!this.factureToPay) return 0;
    return this.payMethode === 'SOLDE_PREPAYE' && this.walletBalance !== null
      ? Math.min(this.factureToPay.resteAPayer, this.walletBalance)
      : this.factureToPay.resteAPayer;
  }

  get payTotalEncaisse(): number {
    return Number(this.payMontant) || 0;
  }

  get prepaidPaymentAmount(): number {
    return this.factureToPay && this.walletBalance !== null
      ? Math.min(this.factureToPay.resteAPayer, this.walletBalance)
      : 0;
  }

  searchNumero = '';
  searchImmatriculation = '';
  searchClientTelephone = '';
  clientMatriculeById: Record<number, string> = {};
  private searchDebounce: any = null;
  private loadSub?: Subscription;
  private destroyed = false;

  filterStatut = '';
  dateDebut = '';
  dateFin = '';
  filterClient = '';
  showDateFilter = false;
  successMessage = '';
  errorMessage = '';

  ngOnInit() {
    this.clientService.getAll({ size: 500 }).pipe(catchError(() => of([]))).subscribe({
      next: res => {
        const map: Record<number, string> = {};
        for (const client of extractContent<any>(res as any)) {
          if (client?.id != null && client?.matricule) {
            map[Number(client.id)] = String(client.matricule);
          }
        }
        this.clientMatriculeById = map;
        if (this.searchClientTelephone.trim() || this.filterClient.trim()) {
          this.applyFilter();
        }
        if (!this.destroyed) this.cdr.markForCheck();
      },
    });
    this.route.queryParams.subscribe(params => {
      if (params['action'] === 'new') {
        this.router.navigate(['/app/bons-livraison']);
        return;
      }
      if (params['statut']) {
        this.filterStatut = params['statut'];
      } else {
        this.filterStatut = '';
      }
      this.showDateFilter = params['search'] === 'client-date';
      this.page = 1;
      this.loadData();

      if (params['detailId']) {
        const detailId = Number(params['detailId']);
        if (Number.isFinite(detailId) && detailId > 0) {
          this.openDetailById(detailId);
        }
      }
    });
  }

  ngOnDestroy() {
    this.destroyed = true;
    this.loadSub?.unsubscribe();
    if (this.searchDebounce) {
      clearTimeout(this.searchDebounce);
    }
  }

  get hasActiveFilters(): boolean {
    return Boolean(
      this.searchTerm ||
      this.searchNumero.trim() ||
      this.searchImmatriculation.trim() ||
      this.searchClientTelephone.trim() ||
      this.filterClient.trim() ||
      this.filterStatut ||
      this.dateDebut ||
      this.dateFin
    );
  }

  override get totalPages(): number {
    return this.hasActiveFilters
      ? (Math.ceil(this.filtered.length / this.pageSize) || 1)
      : super.totalPages;
  }

  get displayTotalElements(): number {
    return this.hasActiveFilters ? this.filtered.length : this.totalElements;
  }

  loadData() {
    this.load();
  }

  load() {
    this.loadSub?.unsubscribe();
    this.loading = true;
    this.errorMessage = '';
    this.cdr.markForCheck();

    const numero = this.searchNumero.trim();
    const immatriculation = this.searchImmatriculation.trim();
    const clientTelephone = this.searchClientTelephone.trim();
    const clientExtra = this.filterClient.trim();
    const effectiveKeyword = this.searchTerm || numero || immatriculation || undefined;
    const isFiltering = this.hasActiveFilters;

    const params: Record<string, any> = {
      ...this.getPageParams({
        page: isFiltering ? 0 : this.page - 1,
        size: isFiltering ? 1000 : this.pageSize,
      }),
      ...(effectiveKeyword ? { keyword: effectiveKeyword } : {}),
      ...(numero ? { numero } : {}),
      ...(immatriculation ? { immatriculation } : {}),
      ...(clientTelephone ? { clientTelephone } : {}),
      ...(clientExtra ? { client: clientExtra } : {}),
      ...(this.filterStatut ? { statut: this.filterStatut } : {}),
      ...(this.dateDebut ? { dateDebut: this.dateDebut } : {}),
      ...(this.dateFin ? { dateFin: this.dateFin } : {}),
    };

    this.loadSub = this.service.getAll(params).pipe(
      finalize(() => {
        this.loading = false;
        if (!this.destroyed) this.cdr.detectChanges();
      })
    ).subscribe({
      next: data => {
        try {
          const arr = this.applyPageResponse<FactureListModel>(data);
          this.factures = (Array.isArray(arr) ? [...arr] : []).sort((a: any, b: any) => (b?.id ?? 0) - (a?.id ?? 0));
          this.applyFilter();
        } catch {
          this.factures = [];
          this.filtered = [];
        } finally {
          this.loading = false;
          if (!this.destroyed) this.cdr.detectChanges();
        }
      },
      error: err => {
        this.factures = [];
        this.filtered = [];
        this.totalElements = 0;
        this.serverTotalPages = 1;
        this.errorMessage = err?.error?.message || 'Impossible de charger les factures.';
        this.loading = false;
        if (!this.destroyed) this.cdr.detectChanges();
      },
    });
  }

  triggerSearch(immediate = false) {
    if (this.searchDebounce) {
      clearTimeout(this.searchDebounce);
      this.searchDebounce = null;
    }
    this.page = 1;
    if (immediate) {
      this.loadData();
      return;
    }
    this.searchDebounce = setTimeout(() => {
      this.searchDebounce = null;
      this.loadData();
    }, 300);
  }

  resetFilters() {
    this.searchNumero = '';
    this.searchImmatriculation = '';
    this.searchClientTelephone = '';
    this.searchTerm = '';
    this.filterStatut = '';
    this.dateDebut = '';
    this.dateFin = '';
    this.filterClient = '';
    this.page = 1;
    this.loadData();
  }

  clientNumeroLabel(f: FactureListModel | FactureDetailsViewModel): string {
    const anyFacture = f as any;
    const matricule = f.clientNumero ?? f.numeroClient ?? f.clientMatricule ?? anyFacture?.client?.matricule ?? (f.clientId != null ? this.clientMatriculeById[f.clientId] : undefined);
    if (matricule != null && String(matricule).trim()) return String(matricule).trim();
    const cid = f.clientId ?? anyFacture?.client?.id;
    if (cid != null) return String(cid);
    return '—';
  }

  immatriculationLabel(f: FactureListModel | FactureDetailsViewModel): string {
    const anyFacture = f as any;
    return String(f.immatriculation ?? f.vehiculeImmatriculation ?? anyFacture?.vehicule?.immatriculation ?? '').trim() || '—';
  }

  applyFilter() {
    let data = this.factures || [];
    // Soldé par le reçu mais pas encore validé : reste « en cours » jusqu'à la validation.
    if (this.filterStatut === 'EN_COURS') {
      data = data.filter(f => f.statutPaiement !== 'PAYE' || !f.dateValidation);
    } else if (this.filterStatut === 'PAYE') {
      data = data.filter(f => f.statutPaiement === 'PAYE' && !!f.dateValidation);
    } else if (this.filterStatut === 'A_VALIDER') {
      data = data.filter(f => this.peutValider(f));
    }
    if (this.searchNumero.trim()) {
      const q = this.searchNumero.trim().toLowerCase();
      data = data.filter(f => String(f.numero ?? '').toLowerCase().includes(q));
    }
    if (this.searchImmatriculation.trim()) {
      const q = this.searchImmatriculation.trim().toLowerCase();
      data = data.filter(f => {
        const anyFacture = f as any;
        const immat = String(f.immatriculation ?? f.vehiculeImmatriculation ?? anyFacture?.vehicule?.immatriculation ?? '').toLowerCase();
        return immat.includes(q);
      });
    }
    if (this.searchTerm) {
      const kw = String(this.searchTerm).toLowerCase();
      const chiffres = kw.replace(/\D/g, '');
      if (chiffres.length < 6) {
        data = data.filter(f => {
          const anyFacture = f as any;
          const immat = String(f.immatriculation ?? f.vehiculeImmatriculation ?? anyFacture?.vehicule?.immatriculation ?? '').toLowerCase();
          return (
            String(f.numero ?? '').toLowerCase().includes(kw) ||
            String(f.clientNom ?? '').toLowerCase().includes(kw) ||
            immat.includes(kw) ||
            this.clientNumeroLabel(f).toLowerCase().includes(kw) ||
            String(f.clientId ?? '').includes(kw)
          );
        });
      }
    }
    if (this.dateDebut) {
      data = data.filter(f => {
        const d = this.getDateString(f.dateCreation);
        return d ? d >= this.dateDebut : false;
      });
    }
    if (this.dateFin) {
      data = data.filter(f => {
        const d = this.getDateString(f.dateCreation);
        return d ? d <= this.dateFin : false;
      });
    }
    if (this.filterClient) {
      const cKw = this.filterClient.toLowerCase();
      const chiffres = cKw.replace(/\D/g, '');
      const chercheIdentifiantExplicite = /^client\s*#?\s*\d+$/i.test(cKw) || /^#\d+$/.test(cKw);
      if (chiffres.length < 6 && !chercheIdentifiantExplicite) {
        data = data.filter(f =>
          String(f.clientNom ?? '').toLowerCase().includes(cKw) ||
          this.clientNumeroLabel(f).toLowerCase().includes(cKw) ||
          String(f.clientId ?? '').includes(cKw)
        );
      }
    }
    this.filtered = data;
    const maxPages = Math.ceil(this.filtered.length / this.pageSize) || 1;
    if (this.hasActiveFilters && this.page > maxPages) {
      this.page = 1;
    }
  }

  private getDateString(d: any): string {
    if (!d) return '';
    if (typeof d === 'string') return d.slice(0, 10);
    if (Array.isArray(d)) {
      const [year, month, day] = d;
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
    return '';
  }

  onStatutFilter(e: Event) {
    this.filterStatut = (e.target as HTMLSelectElement).value;
    this.page = 1;
    this.loadData();
  }

  // onSearch is inherited from BasePaginatedComponent

  openCreate() {
    this.router.navigate(['/app/bons-livraison']);
  }

  // ── Detail ──────────────────────────────────────────────────────

  openDetail(f: FactureListModel) {
    this.selectedFacture = {
      ...f,
      lignesPieces: [],
      lignesMainDoeuvres: [],
      recus: [],
    };
    this.fetchDetail(f.id);
  }

  openDetailById(id: number) {
    this.selectedFacture = {
      id,
      numero: 'Chargement…',
      dateCreation: '',
      montantHT: 0,
      montantTVA: 0,
      montantTTC: 0,
      montantTimbre: 0,
      montantAutre: 0,
      montantTotal: 0,
      montantPaye: 0,
      resteAPayer: 0,
      statutPaiement: 'NON_PAYE',
      agentNom: '',
      remarque: null,
      kilometrage: 0,
      clientId: 0,
      clientNom: '',
      immatriculation: null,
      marque: null,
      modele: null,
      annee: null,
      lignesPieces: [],
      lignesMainDoeuvres: [],
      recus: [],
    };
    this.fetchDetail(id);
  }

  private fetchDetail(id: number) {
    this.selectedFactureLoading = true;
    this.factureAvoirs = [];
    this.loadingFactureAvoirs = true;
    this.cdr.markForCheck();
    this.service.getById(id).subscribe({
      next: detail => {
        if (this.selectedFacture?.id !== id) return;
        this.applyFactureDetail(detail);
      },
      error: err => {
        if (this.selectedFacture?.id !== id) return;
        this.selectedFacture = null;
        this.selectedFactureLoading = false;
        this.errorMessage = err?.error?.message || 'Impossible de charger le détail de cette facture.';
        this.cdr.markForCheck();
      },
    });
    this.avoirTtcService.getByFacture(id).pipe(
      catchError(() => of([])),
      finalize(() => {
        this.loadingFactureAvoirs = false;
        if (!this.destroyed) this.cdr.markForCheck();
      })
    ).subscribe(avoirs => {
      if (this.selectedFacture?.id !== id) return;
      this.factureAvoirs = Array.isArray(avoirs) ? avoirs : [];
      this.cdr.markForCheck();
    });
  }

  private applyFactureDetail(detail: FactureModel) {
    this.selectedFacture = {
      ...detail,
      lignesPieces: detail.lignesPieces ?? [],
      lignesMainDoeuvres: detail.lignesMainDoeuvres ?? [],
      recus: detail.recus ?? [],
    };
    this.selectedFactureLoading = false;
    this.cdr.markForCheck();
  }

  pieceDesignation(l: EnrichableLignePiece): string {
    return resolvePieceDesignation(l);
  }

  pieceType(l: EnrichableLignePiece): PieceLigneType {
    return resolvePieceType(l);
  }

  pieceTypeClass(l: EnrichableLignePiece): string {
    return pieceTypeBadgeClass(this.pieceType(l));
  }
  closeDetail() { this.selectedFacture = null; this.selectedFactureLoading = false; this.factureAvoirs = []; }

  async delete(id: number) {
    if (!await this.confirmation.confirm('Supprimer cette facture ?')) return;
    this.service.delete(id).subscribe({
      next: () => { this.load(); this.closeDetail(); this.notify('Facture supprimée.'); },
      error: () => this.notifyError('Erreur lors de la suppression.'),
    });
  }

  // ── Payment ─────────────────────────────────────────────────────

  openPayModal(f: FactureListModel) {
    this.factureToPay = f;
    this.payMontant = f.resteAPayer;
    this.payMethode = modePaiementRecu(f.modePaiement);
    this.walletBalance = null;
    this.walletLoadError = false;
    this.paymentHistory = [];
    this.paymentHistoryLoading = true;
    this.paymentHistoryError = false;
    this.showPayModal = true;
    this.service.getById(f.id).subscribe({
      next: facture => {
        if (this.factureToPay?.id !== f.id) return;
        this.paymentHistory = facture.recus ?? [];
        this.paymentHistoryLoading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        if (this.factureToPay?.id !== f.id) return;
        this.paymentHistory = [];
        this.paymentHistoryLoading = false;
        this.paymentHistoryError = true;
        this.cdr.markForCheck();
      },
    });
    this.clientService.getPortefeuille(f.clientId).subscribe({
      next: wallet => {
        this.walletBalance = wallet.solde;
        this.walletLoadError = false;
        if (this.payMethode === 'SOLDE_PREPAYE') this.payMontant = this.prepaidPaymentAmount;
        this.cdr.markForCheck();
      },
      error: () => { this.walletBalance = null; this.walletLoadError = true; this.cdr.markForCheck(); },
    });
  }

  closePayModal() {
    this.showPayModal = false;
    this.factureToPay = null;
    this.paySaving = false;
    this.walletBalance = null;
    this.walletLoadError = false;
    this.paymentHistory = [];
    this.paymentHistoryLoading = false;
    this.paymentHistoryError = false;
  }

  payerAvecSoldePrepay() {
    if (!this.factureToPay || this.walletBalance === null) return;
    const montant = Math.min(this.factureToPay.resteAPayer, this.walletBalance);
    if (montant <= 0) return;
    this.payMethode = 'SOLDE_PREPAYE';
    this.payMontant = montant;
    this.submitPayment();
  }

  onPayMethodChange(mode: string) {
    if (mode === 'SOLDE_PREPAYE' && this.factureToPay && this.walletBalance !== null) {
      this.payMontant = this.prepaidPaymentAmount;
    }
  }

  submitPayment() {
    if (!this.factureToPay || this.paySaving) return;
    if (this.payMontant <= 0) {
      this.notifyError('Montant invalide');
      return;
    }
    if (this.payMethode === 'SOLDE_PREPAYE' && (this.walletBalance === null || this.payMontant > this.walletBalance)) {
      this.notifyError(this.walletBalance === null
        ? (this.walletLoadError ? 'Impossible de charger le solde prépayé.' : 'Le solde prépayé est en cours de chargement.')
        : 'Le montant dépasse le solde prépayé disponible.');
      return;
    }

    this.paySaving = true;
    const factureId = this.factureToPay.id;
    // Encaissement via le reçu du client : le versement règle d'abord ses documents les plus anciens.
    this.recuService.verserPourClient(this.factureToPay.clientId, { montant: this.payMontant, modePaiement: this.payMethode }).subscribe({
      next: () => {
        this.paySaving = false;
        this.closePayModal();
        this.load();
        this.notify('Paiement enregistré avec succès !');
        if (this.selectedFacture?.id === factureId) {
          this.service.getById(factureId).subscribe(updated => {
            if (this.selectedFacture?.id !== factureId) return;
            this.applyFactureDetail(updated);
          });
        }
      },
      error: (err: any) => {
        this.paySaving = false;
        const msg = err.error?.message ?? (typeof err.error === 'string' ? err.error : '');
        this.notifyError(msg || 'Erreur lors du paiement.');
      }
    });
  }

  async downloadPdf(id: number) {
    const layoutKey = await this.pdfLayoutDialog.chooseLayout();
    if (!layoutKey) return;
    this.service.downloadPdf(id, layoutKey).subscribe({
      next: blob => {
        void this.pdfViewer.openBlob(blob, {
          title: `Facture #${id}`,
          fileName: `facture-${id}-${layoutKey === 'AVEC_ENTETE' ? 'avec-entete' : 'sans-entete'}.pdf`,
        });
      },
      error: (err: any) => {
        this.notifyError(err?.error?.message || 'Erreur lors du téléchargement du PDF.');
      },
    });
  }

  modePaiementLabel(mp: string | null | undefined): string {
    const m: Record<string, string> = {
      CHEQUE: 'Chèque', ESPECE: 'Espèces', VIREMENT: 'Virement', SOLDE_PREPAYE: 'Solde prépayé',
      ESPECE_TTC: 'Espèces TTC', CHEQUE_TTC: 'Chèque TTC', ESPECE_HT: 'Espèces HT', CHEQUE_HT: 'Chèque HT',
      WAVE: 'Wave', ORANGE_MONEY: 'Orange Money', CARTE_BANCAIRE: 'Carte bancaire', CARTE: 'Carte', AUTRE: 'Autre',
    };
    return m[mp ?? ''] ?? mp ?? '—';
  }

  formatDate(d: string | number[] | null | undefined): string {
    if (!d) return '—';
    try {
      if (Array.isArray(d)) {
        const [year, month, day, hour, minute, second] = d;
        const datePart = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
        if (hour !== undefined && minute !== undefined) {
          const secPart = second !== undefined ? `:${String(second).padStart(2, '0')}` : '';
          return `${datePart} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}${secPart}`;
        }
        return datePart;
      }
      const raw = String(d);
      const parsed = new Date(d);
      if (Number.isNaN(parsed.getTime())) return raw;
      if (raw.includes('T') || /\d{2}:\d{2}/.test(raw)) {
        return parsed.toLocaleString('fr-FR', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
      }
      return parsed.toLocaleDateString('fr-FR');
    } catch {
      return String(d);
    }
  }
  fmt(n: number): string { return new Intl.NumberFormat('fr-FR').format(n ?? 0); }

  remiseGeneraleFacture(facture: FactureDetailsViewModel): number {
    const remisePieces = (facture.lignesPieces ?? []).reduce((total, ligne) => {
      const brut = (Number(ligne.quantite) || 0) * (Number(ligne.prix) || 0);
      const net = Number.isFinite(Number(ligne.montantTotal))
        ? Number(ligne.montantTotal)
        : Math.round(brut * (1 - (Number(ligne.tauxRemise) || 0) / 100));
      return total + brut - net;
    }, 0);
    const remiseMainDoeuvre = (facture.lignesMainDoeuvres ?? []).reduce((total, ligne) => {
      const brut = (Number(ligne.nbreHeure) || 0) * (Number(ligne.tarifHoraire) || 0);
      const net = Number.isFinite(Number(ligne.montantTotal))
        ? Number(ligne.montantTotal)
        : Math.round(brut * (1 - (Number(ligne.tauxRemise) || 0) / 100));
      return total + brut - net;
    }, 0);
    return remisePieces + remiseMainDoeuvre;
  }

  get paged(): FactureListModel[] {
    if (!this.hasActiveFilters) return this.filtered;
    const start = (this.page - 1) * this.pageSize;
    return this.filtered.slice(start, start + this.pageSize);
  }

  // ── Validation (document payé depuis le reçu du client) ─────────

  validatingId: number | null = null;

  /** Payé en totalité mais pas encore validé : badge « À valider » et action Valider. */
  peutValider(d: { statutPaiement?: string | null; dateValidation?: string | null } | null | undefined): boolean {
    return !!d && d.statutPaiement === 'PAYE' && !d.dateValidation;
  }

  async valider(d: { id?: number | null; numero?: string | null; statutPaiement?: string | null; dateValidation?: string | null }) {
    const id = d.id;
    if (!id || !this.peutValider(d) || this.validatingId !== null) return;
    const ok = await this.confirmation.confirm(
      `Valider la facture ${d.numero ?? ''} ? Elle passera au statut « Payé ».`,
      { title: 'Valider la facture', confirmLabel: 'Valider' }
    );
    if (!ok) return;
    this.validatingId = id;
    this.cdr.markForCheck();
    this.service.valider(id).subscribe({
      next: updated => {
        this.validatingId = null;
        const date = updated?.dateValidation ?? new Date().toISOString();
        d.dateValidation = date;
        if (this.selectedFacture?.id === id) this.selectedFacture.dateValidation = date;
        this.notify(`Facture ${d.numero ?? ''} validée.`);
        this.load();
        this.cdr.markForCheck();
      },
      error: (err: any) => {
        this.validatingId = null;
        this.notifyError(err?.error?.message || 'Erreur lors de la validation.');
        this.cdr.markForCheck();
      }
    });
  }

  private notify(msg: string) {
    this.successMessage = msg;
    setTimeout(() => this.successMessage = '', 3500);
  }
  private notifyError(msg: string) {
    this.errorMessage = msg;
    setTimeout(() => this.errorMessage = '', 3500);
  }
}
