import { SkeletonComponent } from '../../shared/components/skeleton/skeleton.component';
import { AuthService } from '../../core/services/auth.service';
import { Component, inject, OnInit, ChangeDetectorRef } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, FormsModule, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { ActivatedRoute, Router } from '@angular/router';
import { ProformaService } from './proforma.service';
import { ConfirmationService } from '../../shared/components/confirmation/confirmation.service';
import { PdfLayoutDialogService } from '../../shared/components/pdf-layout-dialog/pdf-layout-dialog.service';
import { PdfViewerService } from '../../shared/components/pdf-viewer/pdf-viewer.service';
import { BonDeCommandeService } from '../bons-commande/bon-de-commande.service';
import { ClientService } from '../clients/client.service';
import { VehiculeService } from '../vehicules/vehicule.service';
import { PieceDetacheeService } from '../pieces-detachees/piece-detachee.service';
import { MainDoeuvreService } from '../main-doeuvre/main-doeuvre.service';
import { OrdreTravailService } from '../ordres-travail/ordre-travail.service';
import { CommonModule, NgClass } from '@angular/common';
import { Proforma, BonDeCommande, ClientModel, VehiculeModel, PieceDetache, MainDoeuvreModel, extractContent, getEtapeFromStatutOT, getPathFromEtapeOT } from '../../shared/models/index';
import { LucidePencil, LucideTrash2, LucidePlus, LucideSearch, LucideX } from '@lucide/angular';
import { BasePaginatedComponent } from '../../shared/components/base-paginated.component';
import { ProformaPrintComponent, montantEnLettresFCFA } from '../../shared/document-print';
import { SearchableSelectComponent } from '../../shared/components/searchable-select/searchable-select.component';
import { FiscalConfigurationService } from '../gestion-tva/fiscal-configuration.service';

export interface LignePieceFormItem {
  id?: number;
  pieceId?: number | null;
  piece?: PieceDetache;
  isCustom: boolean;
  type?: 'PDP' | 'PDG' | 'PDS';
  designationPds?: string;
  quantite: number;
  prix: number;
  prixCatalogue?: number | null;
  manquant?: number;
  stockDisponible?: number;
  tauxRemise?: number;
  dateHeureSaisie?: string | null;
}

export interface LigneMOFormItem {
  id?: number;
  mainDoeuvreId: number;
  mo?: MainDoeuvreModel;
  descriptionMainDoeuvre?: string;
  nbreHeure: number;
  tarifHoraire: number;
  tauxRemise?: number;
  dateHeureSaisie?: string | null;
}

@Component({
  selector: 'app-proforma',
  standalone: true,
  imports: [
    SkeletonComponent,
    CommonModule,
    ReactiveFormsModule,
    FormsModule,
    NgClass,
    LucidePencil,
    LucideTrash2,
    LucidePlus,
    LucideSearch,
    LucideX,
    ProformaPrintComponent,
    SearchableSelectComponent
  ],
  templateUrl: './proforma.component.html',
})
export class ProformaComponent extends BasePaginatedComponent implements OnInit {
  canUse(action: string): boolean {
    return this.permissionAuth.hasPermission('PROFORMA_' + action);
  }

  private readonly permissionAuth = inject(AuthService);
  private confirmation = inject(ConfirmationService);
  private pdfLayoutDialog = inject(PdfLayoutDialogService);
  private pdfViewer = inject(PdfViewerService);
  private cdr = inject(ChangeDetectorRef);
  private service = inject(ProformaService);
  private bcService = inject(BonDeCommandeService);
  private clientService = inject(ClientService);
  private vehiculeService = inject(VehiculeService);
  private pieceService = inject(PieceDetacheeService);
  private mdService = inject(MainDoeuvreService);
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private fiscalConfigurationService = inject(FiscalConfigurationService);
  private router = inject(Router);
  private otService = inject(OrdreTravailService);
  private currentTvaRate = 18;
  currentTimbreFiscalRate = 1;
  private remiseClientLookupVersion = 0;
  private remiseClientChargeePour: number | null = null;
  remiseClientPourcentage = 0;
  remiseClientEnChargement = false;
  remiseClientErreur = '';

  proformas: Proforma[] = [];
  filtered: Proforma[] = [];
  clients: ClientModel[] = [];
  vehicules: VehiculeModel[] = [];
  clientVehicules: VehiculeModel[] = [];
  bonsCommande: BonDeCommande[] = [];
  pieces: PieceDetache[] = [];
  mainsDoeuvre: MainDoeuvreModel[] = [];

  bcLinked = false;
  bcOpen = false;
  bcFilter = '';

  loading = true;
  saving = false;
  showModal = false;
  isNew = true;
  editingId: number | null = null;
  selectedProforma: Proforma | null = null;
  selectedProformaForPrint: any = null;

  clientOpen = false;
  vehiculeOpen = false;
  clientFilter = '';
  vehiculeFilter = '';

  statutFilter = '';
  successMessage = '';
  errorMessage = '';
  warningMessage = '';
  returnTo: string | null = null;

  // Formulaire d'en-tête / métadonnées
  form: FormGroup = this.fb.group({
    bonDeCommandeId: [null as number | null],
    clientId: [null, Validators.required],
    vehiculeId: [null],
    kilometrage: [0, [Validators.required, Validators.min(0)]],
    immatriculation: [''],
    numeroChassis: [''],
    marque: [''],
    modele: [''],
    annee: [null],
    numeroBonDeCommande: [''],
    remarque: [''],
    tvaRate: [18],
    appliquerTVA: [true],
    montantTimbre: [0],
    montantAutre: [0],
  });

  // Lignes dynamiques (PDP, PDG, PDS & MO)
  lignesPieces: LignePieceFormItem[] = [];
  lignesMO: LigneMOFormItem[] = [];

  // Formulaire d'ajout PDP
  piecePdpAjouter: number | null = null;
  qteAjouterPdp = 1;
  prixAjouterPdp: number | null = null;

  // Formulaire d'ajout PDG
  piecePdgAjouter: number | null = null;
  qteAjouterPdg = 1;
  prixAjouterPdg: number | null = null;

  // Formulaire d'ajout PDS (Hors catalogue)
  pieceCustomDesignation = '';
  pieceCustomQuantite = 1;
  pieceCustomPrix: number | null = null;

  // Formulaire d'ajout Main d'œuvre
  moAjouter: number | null = null;
  qteAjouterMO = 1;
  prixAjouterMO: number | null = null;

  ngOnInit() {
    this.fiscalConfigurationService.getCurrent().subscribe({
      next: config => { this.currentTvaRate = config.tvaRate; this.currentTimbreFiscalRate = config.timbreFiscalRate; },
      error: () => undefined,
    });
    this.load();
    forkJoin({
      clients: this.clientService.getAll(),
      vehicules: this.vehiculeService.getAll(),
      pieces: this.pieceService.getAll(),
      mds: this.mdService.getAll(),
      bonsCommande: this.bcService.getAll(),
    }).subscribe({
      next: ({ clients, vehicules, pieces, mds, bonsCommande }: any) => {
        this.clients = extractContent(clients);
        this.vehicules = extractContent(vehicules);
        this.pieces = extractContent(pieces);
        this.mainsDoeuvre = extractContent(mds).filter((m: any) => !m.isArchived);
        this.bonsCommande = extractContent(bonsCommande);

        // Auto-open modal if openId or action is provided in query params
        this.route.queryParams.subscribe(params => {
          const candidateReturnTo = params['returnTo'];
          this.returnTo = typeof candidateReturnTo === 'string'
            && candidateReturnTo.startsWith('/app/ordres-reparation/')
            && !candidateReturnTo.includes('://')
            ? candidateReturnTo
            : null;
          if (params['action'] === 'new') {
            this.openNew();
          }
          const openId = params['openId'];
          if (openId) {
            const id = Number(openId);
            const p = this.proformas.find(x => x.id === id);
            if (p) {
              this.openEdit(p);
            } else {
              this.service.getById(id).subscribe(prof => {
                if (prof) this.openEdit(prof);
              });
            }
          }
        });
      },
    });
  }

  loadData() {
    this.load();
  }

  load() {
    this.loading = true;
    this.cdr.markForCheck();
    this.service.getAll(this.getPageParams()).subscribe({
      next: data => {
        const list = this.applyPageResponse<Proforma>(data);
        this.proformas = list.sort((a: any, b: any) => b.id - a.id);
        this.applyFilter();
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.proformas = [];
        this.filtered = [];
        this.totalElements = 0;
        this.serverTotalPages = 1;
        this.loading = false;
        this.cdr.markForCheck();
      },
    });
  }

  applyFilter() {
    let list = this.proformas;
    if (this.statutFilter) {
      list = list.filter(p => p.statut === this.statutFilter);
    }
    if (this.searchTerm) {
      const kw = this.searchTerm.toLowerCase();
      list = list.filter(p =>
        p.numero.toLowerCase().includes(kw) ||
        p.clientNom.toLowerCase().includes(kw) ||
        (p.immatriculation ?? '').toLowerCase().includes(kw)
      );
    }
    this.filtered = list;
  }

  onStatutFilterChange(e: Event) {
    this.statutFilter = (e.target as HTMLSelectElement).value;
    this.page = 1;
    this.applyFilter();
    this.cdr.markForCheck();
  }

  // Listes filtrées pour l'ajout
  get piecesPdpFiltrees(): PieceDetache[] {
    return this.pieces.filter(p => p.type === 'PDP' && p.statut !== 'ARCHIVE');
  }

  get piecesPdgFiltrees(): PieceDetache[] {
    return this.pieces.filter(p => p.type === 'PDG' && p.statut !== 'ARCHIVE');
  }

  get selectedPiecePdp(): PieceDetache | undefined {
    return this.piecesPdpFiltrees.find(p => p.id === Number(this.piecePdpAjouter));
  }

  get selectedPiecePdg(): PieceDetache | undefined {
    return this.piecesPdgFiltrees.find(p => p.id === Number(this.piecePdgAjouter));
  }

  get preserveDocumentLinePrices(): boolean {
    return ['ACCEPTE', 'PAYEE', 'PARTIELLEMENT_PAYEE'].includes(this.selectedProforma?.statut ?? '');
  }

  getCataloguePriceForLine(line: LignePieceFormItem): number | null {
    const price = line.prixCatalogue ?? line.piece?.prixUnitaire;
    return price != null && Number.isFinite(Number(price)) ? Number(price) : null;
  }

  get moFiltrees(): MainDoeuvreModel[] {
    return this.mainsDoeuvre.filter(m => !m.isArchived);
  }

  // Sous-listes de pièces par catégorie
  get lignesPiecesPdp(): LignePieceFormItem[] {
    return this.lignesPieces.filter(l => !l.isCustom && (l.type === 'PDP' || l.piece?.type === 'PDP')).slice().reverse();
  }

  get lignesPiecesPdg(): LignePieceFormItem[] {
    return this.lignesPieces.filter(l => !l.isCustom && (l.type === 'PDG' || l.piece?.type === 'PDG')).slice().reverse();
  }

  get lignesPiecesPds(): LignePieceFormItem[] {
    return this.lignesPieces.filter(l => l.isCustom || l.type === 'PDS').slice().reverse();
  }

  get lignesMOList(): LigneMOFormItem[] {
    return this.lignesMO;
  }

  // Formatters pour les searchable selects
  formatPiece = (p: any): string => {
    if (!p) return '';
    const ref = p.reference ? `${p.reference} — ` : '';
    const des = p.designation || '';
    const prix = p.prixUnitaire != null ? ` (${this.fmt(p.prixUnitaire)} FCFA)` : '';
    return `${ref}${des}${prix}`;
  };

  formatMO = (m: any): string => {
    if (!m) return '';
    const desc = m.description || m.categorie?.nom || '';
    const prix = m.prix != null ? ` (${this.fmt(m.prix)} FCFA)` : '';
    return `${desc}${prix}`;
  };

  // Sélections pour ajout
  onPiecePdpSelected(pieceId: any): void {
    if (!pieceId) {
      this.prixAjouterPdp = null;
      return;
    }
    const p = this.pieces.find(item => item.id === Number(pieceId));
    if (p) {
      const price = p.prixUnitaire ?? null;
      this.prixAjouterPdp = price != null ? Number(price) : null;
    }
  }

  onPiecePdgSelected(pieceId: any): void {
    if (!pieceId) {
      this.prixAjouterPdg = null;
      return;
    }
    const p = this.pieces.find(item => item.id === Number(pieceId));
    if (p) {
      const price = p.prixUnitaire ?? null;
      this.prixAjouterPdg = price != null ? Number(price) : null;
    }
  }

  onMoSelected(moId: any): void {
    if (!moId) {
      this.prixAjouterMO = null;
      return;
    }
    const m = this.mainsDoeuvre.find(item => item.id === Number(moId));
    if (m) {
      this.prixAjouterMO = m.prix ?? null;
      if (m.nbreHeure) this.qteAjouterMO = m.nbreHeure;
    }
  }

  // Ajout PDP
  addPiecePdp(): void {
    if (!this.piecePdpAjouter || this.qteAjouterPdp <= 0) return;
    const p = this.pieces.find(item => item.id === Number(this.piecePdpAjouter));
    if (!p) return;

    const unitPrice = p.prixUnitaire;
    if (unitPrice == null || unitPrice < 0) {
      this.errorMessage = 'Le prix de cette PDP doit être renseigné dans le catalogue avant son utilisation.';
      return;
    }
    const existing = this.lignesPieces.find(l => !l.isCustom && l.pieceId === p.id);

    if (existing) {
      existing.quantite += this.qteAjouterPdp;
      if (!this.preserveDocumentLinePrices) existing.prix = unitPrice;
      this.onPieceQuantiteChange(existing);
    } else {
      const item: LignePieceFormItem = {
        dateHeureSaisie: new Date().toISOString(),
        isCustom: false,
        pieceId: p.id,
        piece: p,
        type: 'PDP',
        quantite: this.qteAjouterPdp,
        prix: unitPrice,
        stockDisponible: (p.stockMagasin ?? 0) + (p.stockAtelier ?? 0),
        manquant: Math.max(0, this.qteAjouterPdp - (p.stockMagasin ?? 0)),
      };
      this.lignesPieces.push(item);
    }

    this.piecePdpAjouter = null;
    this.qteAjouterPdp = 1;
    this.prixAjouterPdp = null;
    this.cdr.markForCheck();
  }

  // Ajout PDG
  addPiecePdg(): void {
    if (!this.piecePdgAjouter || this.qteAjouterPdg <= 0) return;
    const p = this.pieces.find(item => item.id === Number(this.piecePdgAjouter));
    if (!p) return;

    const cataloguePrice = p.prixUnitaire;
    if (cataloguePrice == null && (this.prixAjouterPdg == null || this.prixAjouterPdg < 0)) {
      this.errorMessage = 'Le prix de cette PDG est absent du catalogue. Saisissez un prix pour cette ligne.';
      return;
    }
    const unitPrice = cataloguePrice != null ? Number(cataloguePrice) : Number(this.prixAjouterPdg);
    const item: LignePieceFormItem = {
      dateHeureSaisie: new Date().toISOString(),
      isCustom: false,
      pieceId: p.id,
      piece: p,
      type: 'PDG',
      quantite: this.qteAjouterPdg,
      prix: unitPrice,
      prixCatalogue: cataloguePrice,
      stockDisponible: (p.stockMagasin ?? 0) + (p.stockAtelier ?? 0),
      manquant: Math.max(0, this.qteAjouterPdg - (p.stockMagasin ?? 0)),
    };
    this.lignesPieces.push(item);

    this.piecePdgAjouter = null;
    this.qteAjouterPdg = 1;
    this.prixAjouterPdg = null;
    this.cdr.markForCheck();
  }

  // Ajout PDS (Hors catalogue)
  addPieceCustom(): void {
    const des = this.pieceCustomDesignation.trim();
    if (!des || this.pieceCustomQuantite <= 0) return;

    const unitPrice = this.pieceCustomPrix != null && this.pieceCustomPrix >= 0 ? this.pieceCustomPrix : 0;
    const existing = this.lignesPieces.find(l => l.isCustom
      && (l.designationPds || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase() === des.replace(/\s+/g, ' ').toLocaleLowerCase()
      && Math.round(Number(l.prix) || 0) === Math.round(unitPrice)
      && (Number(l.tauxRemise) || 0) === 0);

    if (existing) {
      existing.quantite += this.pieceCustomQuantite;
    } else {
      const item: LignePieceFormItem = {
        dateHeureSaisie: new Date().toISOString(),
        isCustom: true,
        type: 'PDS',
        designationPds: des,
        quantite: this.pieceCustomQuantite,
        prix: unitPrice,
        manquant: 0,
        stockDisponible: 0,
      };
      this.lignesPieces.push(item);
    }

    this.pieceCustomDesignation = '';
    this.pieceCustomQuantite = 1;
    this.pieceCustomPrix = null;
    this.cdr.markForCheck();
  }

  // Ajout MO
  addMO(): void {
    if (!this.moAjouter || this.qteAjouterMO <= 0) return;
    const m = this.mainsDoeuvre.find(item => item.id === Number(this.moAjouter));
    if (!m) return;

    const unitPrice = this.prixAjouterMO != null && this.prixAjouterMO >= 0 ? this.prixAjouterMO : (m.prix ?? 0);
    const existing = this.lignesMO.find(l => l.mainDoeuvreId === m.id);

    if (existing) {
      existing.nbreHeure += this.qteAjouterMO;
      if (unitPrice > 0) existing.tarifHoraire = unitPrice;
    } else {
      const item: LigneMOFormItem = {
        dateHeureSaisie: new Date().toISOString(),
        mainDoeuvreId: m.id,
        mo: m,
        descriptionMainDoeuvre: m.description || m.categorie?.nom,
        nbreHeure: this.qteAjouterMO,
        tarifHoraire: unitPrice,
      };
      this.lignesMO.push(item);
    }

    this.moAjouter = null;
    this.qteAjouterMO = 1;
    this.prixAjouterMO = null;
    this.cdr.markForCheck();
  }

  // Modification & Suppression Pièces
  incrementPiece(item: LignePieceFormItem): void {
    item.quantite = (item.quantite || 0) + 1;
    this.onPieceQuantiteChange(item);
  }

  decrementPiece(item: LignePieceFormItem): void {
    if (item.quantite > 1) {
      item.quantite--;
      this.onPieceQuantiteChange(item);
    }
  }

  onPieceQuantiteChange(item: LignePieceFormItem): void {
    if (!item.isCustom && item.piece) {
      item.manquant = Math.max(0, (item.quantite || 0) - (item.piece?.stockMagasin ?? 0));
    }
    this.cdr.markForCheck();
  }

  removePieceItem(item: LignePieceFormItem): void {
    const idx = this.lignesPieces.indexOf(item);
    if (idx !== -1) {
      this.lignesPieces.splice(idx, 1);
      this.cdr.markForCheck();
    }
  }

  // Modification & Suppression MO
  incrementMO(item: LigneMOFormItem): void {
    item.nbreHeure = (item.nbreHeure || 0) + 1;
    this.cdr.markForCheck();
  }

  decrementMO(item: LigneMOFormItem): void {
    if (item.nbreHeure > 1) {
      item.nbreHeure--;
      this.cdr.markForCheck();
    }
  }

  removeMOItem(item: LigneMOFormItem): void {
    const idx = this.lignesMO.indexOf(item);
    if (idx !== -1) {
      this.lignesMO.splice(idx, 1);
      this.cdr.markForCheck();
    }
  }

  // Bon de Commande
  get bcLabel(): string {
    const id = this.form.get('bonDeCommandeId')?.value;
    if (!id) return '';
    const bc = this.bonsCommande.find(b => b.id === Number(id));
    return bc ? `${bc.numero} — ${bc.immatriculationVehicule ?? ''}` : '';
  }

  get filteredBonsCommande(): BonDeCommande[] {
    if (!this.bcFilter) return this.bonsCommande;
    const kw = this.bcFilter.toLowerCase();
    return this.bonsCommande.filter(bc =>
      bc.numero.toLowerCase().includes(kw) ||
      (bc.immatriculationVehicule ?? '').toLowerCase().includes(kw)
    );
  }

  selectBC(bc: BonDeCommande) {
    this.form.patchValue({ bonDeCommandeId: bc.id, numeroBonDeCommande: bc.numero });
    const vehicule = this.vehicules.find(v => v.id === bc.vehiculeId);
    if (vehicule) {
      this.clientVehicules = [vehicule];
      this.form.patchValue({
        clientId: vehicule.client?.id ?? null,
        vehiculeId: vehicule.id,
        immatriculation: vehicule.immatriculation,
        numeroChassis: vehicule.numeroChassis,
        marque: vehicule.marque,
        modele: vehicule.modele,
        annee: vehicule.annee,
        kilometrage: vehicule.kilometrage ?? 0,
      });
    }
    this.bcLinked = true;
    this.bcFilter = '';
    this.bcOpen = false;
  }

  clearBC() {
    this.form.patchValue({
      bonDeCommandeId: null,
      numeroBonDeCommande: '',
      clientId: null,
      vehiculeId: null,
      immatriculation: '',
      numeroChassis: '',
      marque: '',
      modele: '',
      annee: null,
    });
    this.bcLinked = false;
    this.clientVehicules = [];
  }

  get clientLabel(): string {
    const id = this.form.get('clientId')?.value;
    if (id) {
      const c = this.clients.find(x => x.id === Number(id));
      if (c) return `${c.firstName} ${c.lastName}`;
    }
    return this.selectedProforma?.clientNom || '';
  }

  get vehiculeLabel(): string {
    const id = this.form.get('vehiculeId')?.value;
    if (id) {
      const v = this.vehicules.find(x => x.id === Number(id));
      if (v) return `${v.immatriculation} — ${v.marque}`;
    }
    if (this.selectedProforma?.immatriculation) {
      return `${this.selectedProforma.immatriculation}${this.selectedProforma.marque ? ' — ' + this.selectedProforma.marque : ''}`;
    }
    return '';
  }

  get filteredClients(): ClientModel[] {
    if (!this.clientFilter) return this.clients;
    const kw = this.clientFilter.toLowerCase();
    return this.clients.filter(c =>
      `${c.firstName} ${c.lastName}`.toLowerCase().includes(kw) ||
      (c.phone ?? '').toLowerCase().includes(kw)
    );
  }

  get filteredVehicules(): VehiculeModel[] {
    if (!this.vehiculeFilter) return this.clientVehicules;
    const kw = this.vehiculeFilter.toLowerCase();
    return this.clientVehicules.filter(v =>
      v.immatriculation.toLowerCase().includes(kw) ||
      `${v.marque} ${v.modele}`.toLowerCase().includes(kw)
    );
  }

  selectClient(c: ClientModel) {
    this.clientVehicules = this.vehicules.filter(v => v.client?.id === c.id);
    this.form.patchValue({ clientId: c.id, vehiculeId: null, immatriculation: '', numeroChassis: '', marque: '', modele: '', annee: null });
    this.chargerRemiseCompteClient(c.id, true);
    this.clientFilter = '';
    this.clientOpen = false;
  }

  selectVehicule(v: VehiculeModel | null) {
    if (!v) {
      this.form.patchValue({ vehiculeId: null });
    } else {
      this.form.patchValue({
        vehiculeId: v.id,
        immatriculation: v.immatriculation,
        numeroChassis: v.numeroChassis,
        marque: v.marque,
        modele: v.modele,
        annee: v.annee,
        kilometrage: v.kilometrage ?? 0,
      });
    }
    this.vehiculeFilter = '';
    this.vehiculeOpen = false;
  }

  openNew() {
    if (!this.canUse('CREATE')) return;
    this.isNew = true;
    this.editingId = null;
    this.clientVehicules = [];
    this.clientOpen = false;
    this.vehiculeOpen = false;
    this.clientFilter = '';
    this.vehiculeFilter = '';
    this.bcLinked = false;
    this.bcOpen = false;
    this.bcFilter = '';

    this.form.reset({
      kilometrage: 0,
      montantTimbre: 0,
      montantAutre: 0,
      tvaRate: this.currentTvaRate,
      appliquerTVA: true,
    });
    this.remiseClientLookupVersion++;
    this.remiseClientChargeePour = null;
    this.remiseClientPourcentage = 0;
    this.remiseClientEnChargement = false;
    this.remiseClientErreur = '';

    this.lignesPieces = [];
    this.lignesMO = [];
    this.piecePdpAjouter = null;
    this.qteAjouterPdp = 1;
    this.prixAjouterPdp = null;
    this.piecePdgAjouter = null;
    this.qteAjouterPdg = 1;
    this.prixAjouterPdg = null;
    this.pieceCustomDesignation = '';
    this.pieceCustomQuantite = 1;
    this.pieceCustomPrix = null;
    this.moAjouter = null;
    this.qteAjouterMO = 1;
    this.prixAjouterMO = null;

    this.showModal = true;
    this.cdr.markForCheck();
  }

  openEdit(p: Proforma) {
    if (!this.canUse('UPDATE')) return;
    this.isNew = false;
    this.editingId = p.id;
    this.selectedProforma = p;
    this.populateFormFromProforma(p);
    this.showModal = true;
    this.cdr.markForCheck();

    // Récupérer la version détaillée complète (/details) du backend
    if (p.id) {
      this.service.getDetails(p.id).subscribe({
        next: (fullProforma) => {
          if (fullProforma && this.editingId === fullProforma.id) {
            this.selectedProforma = fullProforma;
            this.populateFormFromProforma(fullProforma);
            this.cdr.markForCheck();
          }
        },
        error: () => {
          // Fallback sur getById standard si /details n'est pas dispo
          this.service.getById(p.id).subscribe({
            next: (fullProforma) => {
              if (fullProforma && this.editingId === fullProforma.id) {
                this.selectedProforma = fullProforma;
                this.populateFormFromProforma(fullProforma);
                this.cdr.markForCheck();
              }
            },
            error: (err) => console.warn('Erreur lors du chargement des détails du proforma:', err)
          });
        }
      });
    }
  }

  closeEditModal(): void {
    this.showModal = false;
    this.cdr.markForCheck();
    if (this.returnTo) {
      const destination = this.returnTo;
      this.returnTo = null;
      this.router.navigateByUrl(destination);
    }
  }

  private populateFormFromProforma(p: any): void {
    const clientId = p.clientId || p.client?.id;
    this.clientVehicules = clientId ? this.vehicules.filter(v => v.client?.id === clientId) : [];
    this.clientOpen = false;
    this.vehiculeOpen = false;
    this.clientFilter = '';
    this.vehiculeFilter = '';
    this.bcOpen = false;
    this.bcFilter = '';

    const bcNum = p.numeroBonDeCommande || p.bonDeCommande?.numero || '';
    const linkedBC = bcNum ? this.bonsCommande.find(b => b.numero === bcNum) ?? null : null;
    this.bcLinked = !!linkedBC;

    this.form.patchValue({
      bonDeCommandeId: linkedBC?.id ?? p.bonDeCommandeId ?? null,
      clientId: clientId ?? null,
      vehiculeId: p.vehiculeId ?? p.vehicule?.id ?? null,
      kilometrage: p.kilometrage ?? p.vehicule?.kilometrage ?? 0,
      immatriculation: p.immatriculation ?? p.vehicule?.immatriculation ?? '',
      numeroChassis: p.numeroChassis ?? p.vehicule?.numeroChassis ?? '',
      marque: p.marque ?? p.vehicule?.marque ?? '',
      modele: p.modele ?? p.vehicule?.modele ?? '',
      annee: p.annee ?? p.vehicule?.annee ?? null,
      numeroBonDeCommande: bcNum,
      remarque: p.remarque ?? '',
      tvaRate: p.tvaRate ?? p.tva ?? 18,
      appliquerTVA: p.tvaApplicable ?? (Number(p.montantTVA) > 0),
      montantTimbre: 0,
      montantAutre: p.montantAutre ?? 0,
    });
    if (clientId) this.chargerRemiseCompteClient(Number(clientId));

    // 1. Charger les lignes de pièces existantes
    const rawPieces: any[] = p.lignesPieces || p.pieces || [];
    this.lignesPieces = [];
    if (rawPieces.length > 0) {
      // Les réponses API sont affichées du plus récent au plus ancien ; on
      // conserve ici l'ordre chronologique pour les prochaines modifications.
      for (const l of [...rawPieces].reverse()) {
        const pieceId = l.pieceId ?? l.piece?.id ?? null;
        const isCustom = !!(l.isCustom || l.custom || !pieceId || l.designationPds);
        const catPiece = !isCustom && pieceId ? this.pieces.find(x => x.id === Number(pieceId)) : (l.piece ?? null);
        
        let pieceType: 'PDP' | 'PDG' | 'PDS' = 'PDP';
        if (isCustom || l.type === 'PDS') {
          pieceType = 'PDS';
        } else if (l.type === 'PDG' || catPiece?.type === 'PDG') {
          pieceType = 'PDG';
        } else {
          pieceType = 'PDP';
        }

        const qte = Number(l.quantite ?? l.qte ?? 1) || 1;
        const prixHistorique = l.prix ?? l.prixUnitaire;
        const prixCatalogue = l.prixCatalogue ?? catPiece?.prixUnitaire ?? null;
        let unitPrice = 0;
        if (!isCustom && !this.preserveDocumentLinePrices && prixCatalogue != null) {
          unitPrice = Number(prixCatalogue);
        } else if (!isCustom && !this.preserveDocumentLinePrices && pieceType === 'PDP') {
          unitPrice = 0;
        } else if (prixHistorique != null && Number(prixHistorique) >= 0) {
          unitPrice = Number(prixHistorique);
        } else if (l.montantTotal != null && qte > 0) {
          unitPrice = Number(l.montantTotal) / qte;
        }

        const des = l.designationPds || l.designationPiece || l.designation || catPiece?.designation || (isCustom ? 'Pièce à saisir' : 'Pièce détachée');
        const ref = l.referencePiece || l.reference || catPiece?.reference || '';

        this.lignesPieces.push({
          id: l.id,
          dateHeureSaisie: l.dateHeureSaisie ?? null,
          pieceId: isCustom ? null : (pieceId ? Number(pieceId) : null),
          piece: catPiece ? { ...catPiece, reference: ref || catPiece.reference, designation: des || catPiece.designation } : null,
          isCustom,
          type: pieceType,
          designationPds: des,
          quantite: qte,
          prix: unitPrice,
          prixCatalogue: prixCatalogue == null ? null : Number(prixCatalogue),
          tauxRemise: Number(l.tauxRemise) || 0,
          stockDisponible: catPiece ? ((catPiece.stockMagasin ?? 0) + (catPiece.stockAtelier ?? 0)) : 0,
          manquant: catPiece ? Math.max(0, qte - (catPiece.stockMagasin ?? 0)) : 0,
        });
      }
    }

    // 2. Charger les prestations de main-d'œuvre existantes
    const rawMO: any[] = p.lignesMainDoeuvres || p.lignesMainDoeuvre || p.mainsDoeuvre || [];
    this.lignesMO = [];
    if (rawMO.length > 0) {
      for (const l of rawMO) {
        const moId = l.mainDoeuvreId ?? l.mainDoeuvre?.id ?? null;
        const catMO = moId ? this.mainsDoeuvre.find(x => x.id === Number(moId)) : (l.mainDoeuvre ?? null);
        const heures = Number(l.nbreHeure ?? l.heures ?? l.quantite ?? 1) || 1;
        
        let tarif = 0;
        if (l.tarifHoraire != null && Number(l.tarifHoraire) >= 0) {
          tarif = Number(l.tarifHoraire);
        } else if (l.prix != null && Number(l.prix) >= 0) {
          tarif = Number(l.prix);
        } else if (l.prixUnitaire != null && Number(l.prixUnitaire) >= 0) {
          tarif = Number(l.prixUnitaire);
        } else if (l.montantTotal != null && heures > 0) {
          tarif = Number(l.montantTotal) / heures;
        } else if (catMO?.prix != null) {
          tarif = Number(catMO.prix);
        }

        const desc = l.descriptionMainDoeuvre || l.description || l.nom || catMO?.description || catMO?.categorie?.nom || 'Prestation main-d’œuvre';

        this.lignesMO.push({
          id: l.id,
          dateHeureSaisie: l.dateHeureSaisie ?? null,
          mainDoeuvreId: moId ? Number(moId) : 0,
          mo: catMO,
          descriptionMainDoeuvre: desc,
          nbreHeure: heures,
          tarifHoraire: tarif,
          tauxRemise: Number(l.tauxRemise) || 0,
        });
      }
    }

    // Réinitialisation des inputs d'ajout
    this.piecePdpAjouter = null;
    this.qteAjouterPdp = 1;
    this.prixAjouterPdp = null;
    this.piecePdgAjouter = null;
    this.qteAjouterPdg = 1;
    this.prixAjouterPdg = null;
    this.pieceCustomDesignation = '';
    this.pieceCustomQuantite = 1;
    this.pieceCustomPrix = null;
    this.moAjouter = null;
    this.qteAjouterMO = 1;
    this.prixAjouterMO = null;
  }

  openDetail(p: Proforma) {
    this.selectedProforma = p;
    if (p.id) {
      this.service.getDetails(p.id).subscribe({
        next: (fullProforma) => {
          if (fullProforma && this.selectedProforma?.id === fullProforma.id) {
            this.selectedProforma = fullProforma;
            this.cdr.markForCheck();
          }
        },
        error: () => {
          this.service.getById(p.id).subscribe(res => {
            if (res && this.selectedProforma?.id === res.id) {
              this.selectedProforma = res;
              this.cdr.markForCheck();
            }
          });
        }
      });
    }
  }
  closeDetail() { this.selectedProforma = null; }

  creerBonDeSortie(proforma: Proforma): void {
    if (!proforma.ordreReparationId || !proforma.clientId || !proforma.vehiculeId) {
      this.errorMessage = 'Ce proforma doit être lié à un OR, un client et un véhicule pour créer un bon de sortie.';
      return;
    }
    this.closeDetail();
    this.router.navigate(['/app/bons-de-sortie'], {
      queryParams: {
        action: 'new',
        clientId: proforma.clientId,
        vehiculeId: proforma.vehiculeId,
        ordreReparationId: proforma.ordreReparationId,
        returnTo: 'proforma'
      }
    });
  }

  get hasAtLeastOneItem(): boolean {
    return this.lignesPieces.length > 0 || this.lignesMO.length > 0;
  }

  private chargerRemiseCompteClient(clientId: number, forcer = false): void {
    if (!forcer && this.remiseClientChargeePour === clientId) return;
    const version = ++this.remiseClientLookupVersion;
    this.remiseClientChargeePour = clientId;
    this.remiseClientPourcentage = 0;
    this.remiseClientErreur = '';
    const client = this.clients.find(c => c.id === clientId);

    if (client) {
      this.remiseClientPourcentage = Math.max(0, Math.min(100, Number(client.montantRemise) || 0));
      this.remiseClientEnChargement = false;
      this.cdr.markForCheck();
      return;
    }

    this.remiseClientEnChargement = true;
    this.clientService.getById(clientId).subscribe({
      next: (clientDetail) => {
        if (version !== this.remiseClientLookupVersion || Number(this.form.get('clientId')?.value) !== clientId) return;
        this.remiseClientPourcentage = Math.max(0, Math.min(100, Number(clientDetail.montantRemise) || 0));
        this.remiseClientEnChargement = false;
        this.cdr.markForCheck();
      },
      error: () => {
        if (version !== this.remiseClientLookupVersion) return;
        this.remiseClientChargeePour = null;
        this.remiseClientErreur = 'Impossible de vérifier la remise du compte client. Réessayez avant d’enregistrer.';
        this.remiseClientEnChargement = false;
        this.cdr.markForCheck();
      }
    });
  }

  save() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (!this.hasAtLeastOneItem) {
      this.notifyError("Veuillez ajouter au moins une pièce détachée ou une prestation de main-d'œuvre.");
      return;
    }
    if ([...this.lignesPieces, ...this.lignesMO].some(l => {
      const taux = Number(l.tauxRemise ?? 0);
      return !Number.isFinite(taux) || taux < 0 || taux > 100;
    })) {
      this.notifyError('Chaque remise générale doit être comprise entre 0 et 100 %.');
      return;
    }
    if (this.remiseClientEnChargement || this.remiseClientErreur) {
      this.notifyError(this.remiseClientErreur || 'Vérification de la remise du compte client en cours.');
      return;
    }

    this.saving = true;
    const raw = this.form.value;
    const payload = {
      clientId: Number(raw.clientId),
      vehiculeId: raw.vehiculeId ? Number(raw.vehiculeId) : null,
      kilometrage: Number(raw.kilometrage),
      immatriculation: raw.immatriculation || undefined,
      numeroChassis: raw.numeroChassis || undefined,
      marque: raw.marque || undefined,
      modele: raw.modele || undefined,
      annee: raw.annee ? Number(raw.annee) : null,
      numeroBonDeCommande: raw.numeroBonDeCommande || undefined,
      remarque: raw.remarque || undefined,
      tvaRate: raw.tvaRate ? Number(raw.tvaRate) : 18,
      appliquerTVA: raw.appliquerTVA !== false,
      montantTimbre: 0,
      montantAutre: Number(raw.montantAutre) || 0,
      lignesPieces: this.lignesPieces.map(l => ({
        id: l.id,
        pieceId: l.isCustom ? null : l.pieceId,
        isCustom: l.isCustom,
        custom: l.isCustom,
        designationPds: l.isCustom ? l.designationPds : undefined,
        quantite: Number(l.quantite),
        prix: Number(l.prix),
        tauxRemise: Number(l.tauxRemise) || 0,
      })),
      lignesMainDoeuvres: this.lignesMO.map(l => ({
        id: l.id,
        mainDoeuvreId: Number(l.mainDoeuvreId),
        nbreHeure: Number(l.nbreHeure),
        tarifHoraire: Number(l.tarifHoraire),
        tauxRemise: Number(l.tauxRemise) || 0,
      })),
    };

    const req$ = this.isNew
      ? this.service.create(payload)
      : this.service.update(this.editingId!, payload);

    req$.subscribe({
      next: (savedProforma) => {
        this.showModal = false;
        this.load();
        this.saving = false;
        if (this.selectedProforma && this.editingId === this.selectedProforma.id) {
          if (savedProforma && savedProforma.id) {
            this.selectedProforma = savedProforma;
          } else {
            this.service.getById(this.editingId!).subscribe(updated => {
              this.selectedProforma = updated;
              this.cdr.markForCheck();
            });
          }
        }
        const warnings: string[] = savedProforma?.avertissementsFinanciers ?? [];
        if (warnings.length) {
          this.warningMessage = `${this.isNew ? 'Proforma créé' : 'Proforma mis à jour'} avec avertissement : ${warnings.join(' ')}`;
          setTimeout(() => this.warningMessage = '', 9000);
        } else {
          this.notify(this.isNew ? 'Proforma créé avec succès.' : 'Proforma mis à jour avec succès.');
          if (this.returnTo && !this.isNew) {
            const destination = this.returnTo;
            this.returnTo = null;
            this.router.navigateByUrl(destination);
          }
        }
      },
      error: (err) => {
        this.saving = false;
        this.notifyError(err.error?.message || 'Erreur lors de la sauvegarde du proforma.');
      },
    });
  }

  async convertToFacture(id: number) {
    if (!await this.confirmation.confirm('Convertir ce proforma en facture TTC ?')) return;
    this.service.convertToFacture(id).subscribe({
      next: () => { this.load(); this.closeDetail(); this.notify('Proforma converti en facture.'); },
      error: () => this.notifyError('Erreur lors de la conversion.'),
    });
  }

  async validerEnvoi(id: number) {
    if (!await this.confirmation.confirm('Valider les prix et rendre ce proforma visible au client ? Vérifiez les lignes pièces/MO avant de continuer.')) return;
    this.service.validerEnvoi(id).subscribe({
      next: (updated) => {
        this.load();
        if (this.selectedProforma && this.selectedProforma.id === id) {
          this.selectedProforma.visibleClient = updated.visibleClient ?? true;
        }
        this.notify('Proforma validé et envoyé au client.');
      },
      error: (err) => this.notifyError(err.error?.message || "Erreur lors de l'envoi du proforma au client."),
    });
  }

  async validerProforma(id: number) {
    if (!await this.confirmation.confirm('Valider ce proforma ? L\'accord client a-t-il été obtenu ?')) return;
    this.service.valider(id).subscribe({
      next: () => { 
        this.load(); 
        if (this.selectedProforma && this.selectedProforma.id === id) {
          this.selectedProforma.statut = 'ACCEPTE';
        }
        this.notify('Proforma validé.'); 
      },
      error: (err) => this.notifyError(err.error?.message || 'Erreur lors de la validation du proforma.'),
    });
  }

  async creerOrdreTravail(proformaId: number) {
    if (!await this.confirmation.confirm('Initier un Ordre de Travail (OT) d\'atelier à partir de ce proforma validé ?')) return;
    this.otService.createFromProforma(proformaId).subscribe({
      next: (ot) => {
        const etape = ot.etape || getEtapeFromStatutOT(ot.statut);
        const path = getPathFromEtapeOT(etape);
        this.router.navigate(['/app/ordres-travail', ot.id, path]);
      },
      error: (err) => {
        this.notifyError(err.error?.message || 'Erreur lors de la création de l\'ordre de travail.');
      }
    });
  }

  async delete(id: number) {
    if (!await this.confirmation.confirm('Supprimer ce proforma ?')) return;
    this.service.delete(id).subscribe({
      next: () => { this.load(); this.closeDetail(); this.notify('Proforma supprimé.'); },
      error: () => this.notifyError('Erreur lors de la suppression.'),
    });
  }

  async downloadPdf(id: number) {
    const layoutKey = await this.pdfLayoutDialog.chooseLayout();
    if (!layoutKey) return;
    this.service.downloadPdf(id, layoutKey).subscribe(blob => {
      void this.pdfViewer.openBlob(blob, {
        title: `Proforma #${id}`,
        fileName: `proforma-${id}-${layoutKey === 'AVEC_ENTETE' ? 'avec-entete' : 'sans-entete'}.pdf`,
      });
    });
  }

  async ouvrirPdf(id: number) {
    const layoutKey = await this.pdfLayoutDialog.chooseLayout();
    if (!layoutKey) return;
    this.service.downloadPdf(id, layoutKey).subscribe({
      next: (blob) => {
        void this.pdfViewer.openBlob(blob, {
          title: `Proforma #${id}`,
          fileName: `proforma-${id}-${layoutKey === 'AVEC_ENTETE' ? 'avec-entete' : 'sans-entete'}.pdf`,
        });
      },
      error: () => {
        window.open(`/document-viewer/proforma/${id}`, '_blank');
      }
    });
  }

  imprimerProforma(p?: any) {
    const target = p || this.selectedProforma;
    if (!target) return;
    this.selectedProformaForPrint = {
      ...target,
      numero: target.numero || ('DK/' + target.id),
      date: target.dateCreation || target.createdAt || new Date().toISOString(),
      agentNom: target.agentNom || 'EL HAJ',
      client: {
        id: target.clientId || (target.client ? target.client.id : undefined),
        nom: target.clientNom || (target.client ? `${target.client.firstName || ''} ${target.client.lastName || ''}`.trim() : '-'),
        telephone: target.clientTelephone || target.client?.phone || '-',
        email: target.clientEmail || target.client?.email || '-',
        adresse: target.clientAdresse || target.client?.address || 'Dakar'
      },
      vehicule: {
        annee: target.annee || target.vehicule?.annee || '-',
        marque: target.marque || target.vehicule?.marque || '-',
        modele: target.modele || target.vehicule?.modele || '-',
        immatriculation: target.immatriculation || target.vehicule?.immatriculation || '-',
        kilometrage: target.kilometrage || target.vehicule?.kilometrage || '-',
        chassis: target.numeroChassis || target.vehicule?.numeroChassis || target.vehicule?.chassis || '-'
      },
      lignesPieces: (target.lignesPieces || []).map((lp: any) => ({
          reference: lp.referencePiece || lp.piece?.reference || lp.reference || (lp.isCustom ? 'PDS' : '-'),
          designation: lp.designationPiece || lp.piece?.designation || lp.designationPds || lp.designation || '-',
          quantite: lp.quantite,
          remise: Number(lp.tauxRemise) || 0,
          montantRemise: Math.max(0, (lp.quantite || 0) * (lp.prix || lp.prixUnitaire || 0) - (lp.montantTotal ?? (lp.quantite || 0) * (lp.prix || lp.prixUnitaire || 0) * (1 - (Number(lp.tauxRemise) || 0) / 100))),
          prixUnitaire: lp.prixUnitaire || lp.prix || (lp.quantite ? (lp.montantTotal / lp.quantite) : 0),
        totalLigne: lp.montantTotal ?? (lp.quantite || 0) * (lp.prix || lp.prixUnitaire || 0) * (1 - (Number(lp.tauxRemise) || 0) / 100)
        })),
      lignesMainDoeuvres: (target.lignesMainDoeuvres || []).map((lmo: any) => ({
          reference: 'MO',
          designation: lmo.descriptionMainDoeuvre || lmo.mainDoeuvre?.description || lmo.mainDoeuvre?.categorie?.nom || 'Main-d\'œuvre',
          quantite: lmo.nbreHeure || lmo.quantite || 1,
          remise: Number(lmo.tauxRemise) || 0,
          montantRemise: Math.max(0, (lmo.nbreHeure || 1) * (lmo.tarifHoraire || lmo.prix || 0) - (lmo.montantTotal ?? (lmo.nbreHeure || 1) * (lmo.tarifHoraire || lmo.prix || 0) * (1 - (Number(lmo.tauxRemise) || 0) / 100))),
          prixUnitaire: lmo.tarifHoraire || lmo.prix || 0,
          totalLigne: lmo.montantTotal ?? (lmo.nbreHeure || 1) * (lmo.tarifHoraire || lmo.prix || 0) * (1 - (Number(lmo.tauxRemise) || 0) / 100)
        })),
      remarques: target.remarque || '',
      totalHT: target.montantHT || target.totalHt || 0,
      montantRemiseGenerale: (target.lignesPieces || []).reduce((sum: number, line: any) => sum + Math.max(0, (line.quantite || 0) * (line.prix || 0) - (line.montantTotal ?? (line.quantite || 0) * (line.prix || 0) * (1 - (Number(line.tauxRemise) || 0) / 100))), 0)
        + (target.lignesMainDoeuvres || []).reduce((sum: number, line: any) => sum + Math.max(0, (line.nbreHeure || 0) * (line.tarifHoraire || 0) - (line.montantTotal ?? (line.nbreHeure || 0) * (line.tarifHoraire || 0) * (1 - (Number(line.tauxRemise) || 0) / 100))), 0),
      tva: target.montantTVA || target.montantTva || 0,
      tvaApplicable: target.tvaApplicable ?? ((target.montantTVA || target.montantTva || 0) > 0),
      timbreFiscalRate: target.timbreFiscalRate ?? this.currentTimbreFiscalRate,
      timbre: 0,
      tauxRemiseClient: target.tauxRemiseClient || 0,
      montantRemiseClient: target.montantRemiseClient || 0,
      totalTTC: target.montantTTC || target.totalTtc || target.montantTotal || 0,
      montantEnLettres: montantEnLettresFCFA(target.montantTTC || target.totalTtc || target.montantTotal || 0)
    };
    this.cdr.detectChanges();
    setTimeout(() => {
      window.print();
    }, 50);
  }

  // Calculs dynamiques
  get totalPieces(): number {
    return this.lignesPieces.reduce((s, l) => s + this.montantLignePieceNet(l), 0);
  }

  get totalMO(): number {
    return this.lignesMO.reduce((s, l) => s + this.montantLigneMoNet(l), 0);
  }

  montantLignePieceNet(ligne: LignePieceFormItem): number {
    const brut = (Number(ligne.quantite) || 0) * (Number(ligne.prix) || 0);
    return this.arrondirMontant(brut * (1 - this.tauxRemiseLigne(ligne.tauxRemise) / 100));
  }

  montantRemisePiece(ligne: LignePieceFormItem): number {
    return this.arrondirMontant((Number(ligne.quantite) || 0) * (Number(ligne.prix) || 0) - this.montantLignePieceNet(ligne));
  }

  montantLigneMoNet(ligne: LigneMOFormItem): number {
    const brut = (Number(ligne.nbreHeure) || 0) * (Number(ligne.tarifHoraire) || 0);
    return this.arrondirMontant(brut * (1 - this.tauxRemiseLigne(ligne.tauxRemise) / 100));
  }

  private tauxRemiseLigne(taux: number | undefined): number {
    const valeur = Number(taux) || 0;
    return Math.max(0, Math.min(100, valeur));
  }

  onRemiseGeneraleChange(): void {
    this.cdr.markForCheck();
  }

  montantRemiseMo(ligne: LigneMOFormItem): number {
    return this.arrondirMontant((Number(ligne.nbreHeure) || 0) * (Number(ligne.tarifHoraire) || 0) - this.montantLigneMoNet(ligne));
  }

  private arrondirMontant(montant: number): number {
    return Math.round((montant + Number.EPSILON) * 100) / 100;
  }

  get montantRemiseGenerale(): number {
    return this.lignesPieces.reduce((total, ligne) => total + this.montantRemisePiece(ligne), 0)
      + this.lignesMO.reduce((total, ligne) => total + this.montantRemiseMo(ligne), 0);
  }

  get montantRemiseCompteClient(): number {
    return this.arrondirMontant(this.totalPieces * this.remiseClientPourcentage / 100);
  }

  get totalPiecesApresRemiseClient(): number {
    return this.arrondirMontant(this.totalPieces - this.montantRemiseCompteClient);
  }

  get totalHT(): number {
    return this.totalPiecesApresRemiseClient + this.totalMO;
  }

  get tvaRate(): number {
    const rate = Number(this.form.get('tvaRate')?.value ?? this.currentTvaRate);
    return Number.isFinite(rate) ? rate : this.currentTvaRate;
  }

  get montantTVA(): number {
    return this.form.get('appliquerTVA')?.value === false
      ? 0
      : this.arrondirMontant(this.totalHT * (this.tvaRate / 100));
  }

  get totalTTC(): number {
    return this.totalHT + this.montantTVA + (Number(this.form.get('montantAutre')?.value) || 0);
  }

  get montantTimbreEtAutres(): number {
    return Number(this.form.get('montantAutre')?.value) || 0;
  }

  get tauxTimbreFiscal(): number {
    return Number(this.selectedProforma?.timbreFiscalRate ?? this.currentTimbreFiscalRate) || 0;
  }

  get montantBonCommandeForm(): number {
    const id = this.form.get('bonDeCommandeId')?.value;
    if (!id) return 0;
    return this.bonsCommande.find(b => b.id === Number(id))?.montantTTC ?? 0;
  }

  totalAvecBC(p: Proforma): number {
    const bc = this.bonsCommande.find(b => b.numero === p.numeroBonDeCommande);
    return (bc?.montantTTC ?? 0) + (p.montantTotal || p.montantTTC || 0);
  }

  get montantBCDetail(): number {
    if (!this.selectedProforma?.numeroBonDeCommande) return 0;
    return this.bonsCommande.find(b => b.numero === this.selectedProforma!.numeroBonDeCommande)?.montantTTC ?? 0;
  }

  formatDate(d: string): string { return d ? new Date(d).toLocaleDateString('fr-FR') : '-'; }
  fmt(n: number): string { return new Intl.NumberFormat('fr-FR').format(n ?? 0); }

  get remiseGeneraleDetail(): number {
    const p = this.selectedProforma;
    if (!p) return 0;
    const remisePieces = (p.lignesPieces ?? []).reduce((total, ligne) => {
      const brut = (Number(ligne.quantite) || 0) * (Number(ligne.prix) || 0);
      const net = Math.round(brut * (1 - (Number(ligne.tauxRemise) || 0) / 100));
      return total + brut - net;
    }, 0);
    const remiseMainDoeuvre = (p.lignesMainDoeuvres ?? []).reduce((total, ligne) => {
      const brut = (Number(ligne.nbreHeure) || 0) * (Number(ligne.tarifHoraire) || 0);
      const net = Math.round(brut * (1 - (Number(ligne.tauxRemise) || 0) / 100));
      return total + brut - net;
    }, 0);
    return remisePieces + remiseMainDoeuvre;
  }

  get totalApresRemiseGeneraleDetail(): number {
    const p = this.selectedProforma;
    if (!p) return 0;
    const pieces = (p.lignesPieces ?? []).reduce((s, l) => s + Math.round((Number(l.quantite) || 0) * (Number(l.prix) || 0) * (1 - (Number(l.tauxRemise) || 0) / 100)), 0);
    const mainDoeuvre = (p.lignesMainDoeuvres ?? []).reduce((s, l) => s + Math.round((Number(l.nbreHeure) || 0) * (Number(l.tarifHoraire) || 0) * (1 - (Number(l.tauxRemise) || 0) / 100)), 0);
    return pieces + mainDoeuvre;
  }

  get paged(): Proforma[] {
    return this.filtered;
  }

  private notify(msg: string) {
    this.saving = false; this.successMessage = msg;
    setTimeout(() => this.successMessage = '', 3500);
  }
  private notifyError(msg: string) {
    this.saving = false; this.errorMessage = msg;
    setTimeout(() => this.errorMessage = '', 3500);
  }
}
