import { SkeletonComponent } from '../../shared/components/skeleton/skeleton.component';
import { ConfirmationService } from '../../shared/components/confirmation/confirmation.service';
import { passwordPolicyValidators } from '../../shared/validators/password-policy.validator';
import { AuthService } from '../../core/services/auth.service';
import { Component, inject, OnInit, ChangeDetectorRef } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgClass, DatePipe, DecimalPipe } from '@angular/common';
import { forkJoin } from 'rxjs';
import { ClientService } from './client.service';
import { VehiculeService } from '../vehicules/vehicule.service';
import { BonDeSortieService } from '../bons-de-sortie/bon-de-sortie.service';
import { FactureService } from '../factures/facture.service';
import { ClientModel, ClientListResponse, VehiculeModel, extractContent, PageParams } from '../../shared/models/index';
import { CompteFinancierPayload, CompteFinancierResponse, PortefeuilleClientResponse, SyntheseFinanciereClientResponse } from './models/client-model';
import { FactureListModel } from '../factures/models/facture.model';
import { OrdreReparationHistoriqueClient } from '../ordres-reparation/models/ordre-reparation.model';
import { OrdreReparationService } from '../ordres-reparation/ordre-reparation.service';
import { AlertComponent } from '../../shared/components/alert/alert.component';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';
import { BasePaginatedComponent } from '../../shared/components/base-paginated.component';
import { PhoneInputComponent } from '../../shared/components/phone-input/phone-input.component';
import { RouterLink } from '@angular/router';
import { LucideSearch, LucidePlus, LucidePencil, LucideTrash2, LucideArchive, LucideArchiveRestore, LucideX, LucideCheck, LucideUser, LucideArrowRight, LucideEye, LucideEyeOff } from '@lucide/angular';

import { ExcelImportComponent } from '../../shared/components/excel-import/excel-import.component';

@Component({
  selector: 'app-clients',
  standalone: true,
  imports: [SkeletonComponent, ReactiveFormsModule, NgClass, DatePipe, DecimalPipe, RouterLink, AlertComponent, PaginationComponent, PhoneInputComponent, LucideSearch, LucidePlus, LucidePencil, LucideTrash2, LucideArchive, LucideArchiveRestore, LucideX, LucideCheck, LucideUser, LucideEye, LucideEyeOff, ExcelImportComponent],
  templateUrl: './clients.component.html',
})
export class ClientsComponent extends BasePaginatedComponent implements OnInit {
  canUse(action: string): boolean {
    return this.authService.hasPermission(action.includes(':') ? action.slice(1) : 'CUSTOMER_' + action);
  }

  private confirmation = inject(ConfirmationService);
  private authService = inject(AuthService);

  private cdr = inject(ChangeDetectorRef);
  private fb = inject(FormBuilder);
  private clientService = inject(ClientService);
  private vehiculeService = inject(VehiculeService);
  private bonService = inject(BonDeSortieService);
  private factureService = inject(FactureService);
  private ordreReparationService = inject(OrdreReparationService);

  clients: ClientListResponse[] = [];
  filtered: ClientListResponse[] = [];
  loading = false;
  saving = false;
  successMessage = '';
  errorMessage = '';

  showCreateModal = false;
  showEditModal = false;
  editingClient: ClientListResponse | null = null;

  // 2-step creation
  createStep = 1;
  createdClientId: number | null = null;
  addingVehicle = false;

  showPassword = false;
  showConfirmPassword = false;

  // Fidele modal
  showFideleModal = false;
  fideleClient: ClientListResponse | null = null;
  compteFinancier: CompteFinancierResponse | null = null;
  showRemiseModal = false;
  remiseClient: ClientListResponse | null = null;
  showPortefeuilleModal = false;
  portefeuilleClient: ClientListResponse | null = null;
  portefeuille: PortefeuilleClientResponse | null = null;
  showConditionsModal = false;
  conditionsClient: ClientListResponse | null = null;
  

  // Risk modal (hard delete)
  showRiskModal = false;
  riskClient: ClientListResponse | null = null;
  riskLoading = false;
  riskVehicleCount = 0;
  riskBonCount = 0;
  riskFactureCount = 0;

  filterStatut = '';

  // Detail panel
  selectedClient: ClientListResponse | null = null;
  detailTab: 'profil' | 'vehicules.component' | 'historique' | 'factures' = 'profil';
  clientVehicules: VehiculeModel[] = [];
  loadingVehicules = false;
  vehiculesError = '';
  vehiculePage = 1;
  vehiculePageSize = 10;
  vehiculeTotal = 0;
  vehiculeTotalPages = 0;
  private vehiculeLoadSequence = 0;
  situationFinanciere: SyntheseFinanciereClientResponse | null = null;
  loadingSituationFinanciere = false;
  situationFinanciereError = '';
  private situationLoadSequence = 0;
  clientFactures: FactureListModel[] = [];
  loadingClientFactures = false;
  clientFacturesError = '';
  clientFacturePage = 1;
  clientFacturePageSize = 8;
  clientFacturesTotal = 0;
  clientFacturesTotalPages = 0;
  private clientFacturesLoadSequence = 0;
  private facturesLoadedForClientId: number | null = null;
  clientHistorique: OrdreReparationHistoriqueClient[] = [];
  loadingClientHistorique = false;
  clientHistoriqueError = '';
  clientHistoriquePage = 1;
  clientHistoriquePageSize = 8;
  clientHistoriqueTotal = 0;
  clientHistoriqueTotalPages = 0;
  private clientHistoriqueLoadSequence = 0;
  private historiqueLoadedForClientId: number | null = null;

  createForm = this.fb.group({
    typeClient: ['PARTICULIER' as 'PARTICULIER' | 'ENTREPRISE', Validators.required],
    firstName: ['', Validators.required],
    lastName: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', Validators.required],
    username: [''],
    password: ['', [Validators.required, ...passwordPolicyValidators()]],
    confirmPassword: ['', Validators.required],
    raisonSociale: [''],
    numeroEntreprise: [''],
    emailEntreprise: [''],
    telephoneEntreprise: [''],
    adresseEntreprise: [''],
  });

  vehicleForm = this.fb.group({
    immatriculation: ['', Validators.required],
    marque: ['', Validators.required],
    modele: ['', Validators.required],
    annee: [null as number | null],
    kilometrage: [null as number | null],
    numeroChassis: [''],
  });

  editForm = this.fb.group({
    typeClient: ['PARTICULIER' as 'PARTICULIER' | 'ENTREPRISE', Validators.required],
    firstName: ['', Validators.required],
    lastName: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', Validators.required],
    raisonSociale: [''],
    numeroEntreprise: [''],
    adresseEntreprise: [''],
  });

  fideleForm = this.fb.group({
    raisonSociale: ['', Validators.required],
    ninea: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9]{3,40}$/)]],
    echeance: [null as number | null, [Validators.required, Validators.min(1), Validators.max(3650)]],
    montantPlafondEcheance: [null as number | null, [Validators.required, Validators.min(0.01)]],
    rccm: ['', Validators.required],
    rib: ['', Validators.required],
    actif: [true as boolean, Validators.required],
  });

  remiseForm = this.fb.group({
    montantRemise: [0, [Validators.required, Validators.min(0), Validators.max(100)]],
  });

  portefeuilleForm = this.fb.group({
    montant: [null as number | null, [Validators.required, Validators.min(0.01)]],
    modePaiement: ['ESPECE', Validators.required],
    commentaire: [''],
  });

  conditionsForm = this.fb.group({
    echeanceJours: [null as number | null, [Validators.min(1), Validators.max(3650)]],
    plafondPeriode: [null as number | null, Validators.min(0)],
  });

  ngOnInit() {
    this.loadData();
  }

  loadData() {
    this.loadAll();
  }

  loadAll() {
    this.loading = true;
    const params = this.getPageParams();
    const req$ = this.filterStatut === 'archive'
      ? this.clientService.getArchived(params)
      : this.clientService.getAll(params);

    req$.subscribe({
      next: (res) => {
        const clientsList = this.applyPageResponse<ClientListResponse>(res);
        this.clients = clientsList;
        this.applyFilter();
        this.cdr.markForCheck();
        this.loading = false;
        this.cdr.markForCheck();
        // Refresh selected client data if one is selected
        if (this.selectedClient) {
          const updated = clientsList.find(c => c.id === this.selectedClient!.id);
          if (updated) this.selectedClient = updated;
        }
      },
      error: () => {
        this.loading = false;
        this.cdr.markForCheck();
        this.errorMessage = 'Impossible de charger les clients. Vérifiez que le serveur est démarré.';
      },
    });
  }


  protected override getPageParams(extraParams: Record<string, any> = {}): PageParams {
    const extra: Record<string, any> = { ...extraParams };
    if (this.filterStatut === 'actif') {
      extra['enabled'] = true;
      extra['statut'] = 'actif';
      extra['status'] = 'actif';
    } else if (this.filterStatut === 'archive') {
      extra['enabled'] = false;
      extra['statut'] = 'archive';
      extra['status'] = 'archive';
    }
    return super.getPageParams(extra);
  }

  applyFilter() {
    let data = this.clients;
    if (this.filterStatut === 'actif') data = data.filter(c => c.enabled);
    else if (this.filterStatut === 'archive') data = data.filter(c => !c.enabled);
    if (this.searchTerm) {
      const kw = this.searchTerm.toLowerCase();
      data = data.filter(c =>
        `${c.firstName} ${c.lastName}`.toLowerCase().includes(kw) ||
        c.email.toLowerCase().includes(kw) ||
        c.matricule.toLowerCase().includes(kw) ||
        c.phone.includes(kw)
      );
    }
    this.filtered = data;
  }

  // onSearch inherited from BasePaginatedComponent

  onStatutFilter(event: Event) {
    this.filterStatut = (event.target as HTMLSelectElement).value;
    this.page = 1;
    this.loadData();
  }

  get paged(): ClientListResponse[] { return this.filtered; }

  clientVehicleCount(clientId: number): number {
    const client = this.clients.find(c => c.id === clientId);
    return client?.vehiculeNumbers ?? 0;
  }

  // Avatar color based on client name
  avatarColor(name: string): string {
    const colors = [
      '#3b82f6', '#8b5cf6', '#06b6d4', '#10b981',
      '#f59e0b', '#ef4444', '#ec4899', '#6366f1',
    ];
    let hash = 0;
    for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
    return colors[Math.abs(hash) % colors.length];
  }

  clientInitials(client: ClientListResponse): string {
    return `${client.firstName[0] ?? ''}${client.lastName[0] ?? ''}`.toUpperCase();
  }

  // Detail panel
  selectClient(client: ClientListResponse) {
    this.vehiculeLoadSequence++;
    this.clientFacturesLoadSequence++;
    this.clientHistoriqueLoadSequence++;
    this.selectedClient = client;
    this.detailTab = 'profil';
    this.clientVehicules = [];
    this.vehiculeTotal = 0;
    this.vehiculeTotalPages = 0;
    this.situationFinanciere = null;
    this.situationFinanciereError = '';
    this.loadingVehicules = false;
    this.loadingClientFactures = false;
    this.loadingClientHistorique = false;
    this.clientFactures = [];
    this.clientFacturesTotal = 0;
    this.clientFacturesTotalPages = 0;
    this.clientHistorique = [];
    this.clientHistoriqueTotal = 0;
    this.clientHistoriqueTotalPages = 0;
    this.facturesLoadedForClientId = null;
    this.historiqueLoadedForClientId = null;
    this.clientFacturePage = 1;
    this.clientHistoriquePage = 1;
    if (this.peutConfigurerConditionsFinancieres) {
      this.loadSituationFinanciere(client.id);
    }
  }

  closeDetail() {
    this.selectedClient = null;
    this.clientVehicules = [];
    this.situationFinanciere = null;
    this.clientFactures = [];
    this.clientHistorique = [];
    this.vehiculesError = '';
    this.vehiculeLoadSequence++;
    this.situationLoadSequence++;
    this.clientFacturesLoadSequence++;
    this.clientHistoriqueLoadSequence++;
  }

  setDetailTab(tab: 'profil' | 'vehicules.component' | 'historique' | 'factures') {
    if (tab === 'historique' && !this.peutVoirHistoriqueReparation) return;
    this.detailTab = tab;
    if (!this.selectedClient) return;
    if (tab === 'vehicules.component' && this.clientVehicules.length === 0 && !this.loadingVehicules) {
      this.vehiculePage = 1;
      this.loadClientVehicules(this.selectedClient.id);
    } else if (tab === 'historique' && this.historiqueLoadedForClientId !== this.selectedClient.id) {
      this.loadClientHistorique(this.selectedClient.id, 1);
    } else if (tab === 'factures' && this.facturesLoadedForClientId !== this.selectedClient.id) {
      this.loadClientFactures(this.selectedClient.id, 1);
    }
  }

  loadSituationFinanciere(clientId: number) {
    this.loadingSituationFinanciere = true;
    this.situationFinanciereError = '';
    const sequence = ++this.situationLoadSequence;
    this.clientService.getSyntheseFinanciere(clientId).subscribe({
      next: situation => {
        if (sequence !== this.situationLoadSequence || this.selectedClient?.id !== clientId) return;
        this.situationFinanciere = situation;
        this.loadingSituationFinanciere = false;
        this.cdr.markForCheck();
      },
      error: () => {
        if (sequence !== this.situationLoadSequence) return;
        this.loadingSituationFinanciere = false;
        this.situationFinanciereError = 'Impossible de charger la situation financière de ce client.';
        this.cdr.markForCheck();
      }
    });
  }

  loadClientFactures(clientId: number, page = this.clientFacturePage) {
    this.clientFacturePage = page;
    this.loadingClientFactures = true;
    this.clientFacturesError = '';
    const sequence = ++this.clientFacturesLoadSequence;
    this.factureService.getAll({ clientId, page: page - 1, size: this.clientFacturePageSize }).subscribe({
      next: response => {
        if (sequence !== this.clientFacturesLoadSequence || this.selectedClient?.id !== clientId) return;
        this.clientFactures = response.content ?? [];
        this.clientFacturesTotal = response.totalElements ?? this.clientFactures.length;
        this.clientFacturesTotalPages = response.totalPages ?? Math.ceil(this.clientFacturesTotal / this.clientFacturePageSize);
        this.loadingClientFactures = false;
        this.facturesLoadedForClientId = clientId;
        this.cdr.markForCheck();
      },
      error: () => {
        if (sequence !== this.clientFacturesLoadSequence) return;
        this.loadingClientFactures = false;
        this.clientFacturesError = 'Impossible de charger les factures de ce client.';
        this.cdr.markForCheck();
      }
    });
  }

  loadClientHistorique(clientId: number, page = this.clientHistoriquePage) {
    this.clientHistoriquePage = page;
    this.loadingClientHistorique = true;
    this.clientHistoriqueError = '';
    const sequence = ++this.clientHistoriqueLoadSequence;
    this.ordreReparationService.getHistoriqueClient(clientId, page - 1, this.clientHistoriquePageSize).subscribe({
      next: response => {
        if (sequence !== this.clientHistoriqueLoadSequence || this.selectedClient?.id !== clientId) return;
        this.clientHistorique = response.content ?? [];
        this.clientHistoriqueTotal = response.totalElements ?? this.clientHistorique.length;
        this.clientHistoriqueTotalPages = response.totalPages ?? Math.ceil(this.clientHistoriqueTotal / this.clientHistoriquePageSize);
        this.loadingClientHistorique = false;
        this.historiqueLoadedForClientId = clientId;
        this.cdr.markForCheck();
      },
      error: () => {
        if (sequence !== this.clientHistoriqueLoadSequence) return;
        this.loadingClientHistorique = false;
        this.clientHistoriqueError = 'Impossible de charger l’historique des réparations de ce client.';
        this.cdr.markForCheck();
      }
    });
  }

  onClientFacturePageChange(page: number) {
    if (this.selectedClient && page >= 1 && page <= this.clientFacturesTotalPages && page !== this.clientFacturePage) {
      this.loadClientFactures(this.selectedClient.id, page);
    }
  }

  onClientHistoriquePageChange(page: number) {
    if (this.selectedClient && page >= 1 && page <= this.clientHistoriqueTotalPages && page !== this.clientHistoriquePage) {
      this.loadClientHistorique(this.selectedClient.id, page);
    }
  }

  montantRestantFacture(facture: FactureListModel): number {
    if (facture.resteAPayer != null) return Math.max(0, Number(facture.resteAPayer));
    return Math.max(0, Number(facture.montantTotal ?? 0) - Number(facture.montantPaye ?? 0));
  }

  statutPaiementFacture(facture: FactureListModel): 'PAYE' | 'PARTIEL' | 'NON_PAYE' {
    const reste = this.montantRestantFacture(facture);
    if (reste <= 0) return 'PAYE';
    return Number(facture.montantPaye ?? 0) > 0 ? 'PARTIEL' : 'NON_PAYE';
  }

  dateEcheanceFacture(facture: FactureListModel): Date | null {
    if (facture.dateEcheance) return new Date(facture.dateEcheance);
    const jours = this.situationFinanciere?.echeanceJours;
    if (!facture.dateCreation || !jours || jours <= 0) return null;
    const date = new Date(facture.dateCreation);
    date.setDate(date.getDate() + jours);
    return date;
  }

  etatEcheanceFacture(facture: FactureListModel): 'PAYEE' | 'RETARD' | 'PROCHE' | 'A_JOUR' | 'SANS_ECHEANCE' {
    if (this.montantRestantFacture(facture) <= 0) return 'PAYEE';
    const echeance = this.dateEcheanceFacture(facture);
    if (!echeance || Number.isNaN(echeance.getTime())) return 'SANS_ECHEANCE';
    const jours = (echeance.getTime() - Date.now()) / 86_400_000;
    if (jours < 0) return 'RETARD';
    if (jours <= 7) return 'PROCHE';
    return 'A_JOUR';
  }

  libelleStatutOrdre(statut: string): string {
    const libelles: Record<string, string> = {
      RECEPTION: 'Réception', DIAGNOSTIC: 'Diagnostic', PIECES_MO: 'Pièces & main-d’œuvre',
      PROFORMA: 'Proforma', ORDRE_DE_TRAVAIL: 'Ordre de travail', BL: 'Bon de livraison',
      FACTURATION: 'Facturation', LIVRE: 'Livré', PRET_A_LIVRER: 'Prêt à livrer'
    };
    return libelles[statut] ?? statut.replaceAll('_', ' ');
  }

  get plafondUtilisationPourcent(): number {
    const plafond = this.situationFinanciere?.plafondEncours;
    if (!plafond || plafond <= 0) return 0;
    return Math.min(100, (this.situationFinanciere!.encoursImpayes / plafond) * 100);
  }

  loadClientVehicules(clientId: number, page = this.vehiculePage) {
    this.vehiculePage = page;
    this.loadingVehicules = true;
    this.vehiculesError = '';
    const sequence = ++this.vehiculeLoadSequence;
    this.vehiculeService.getByClientPage(clientId, page - 1, this.vehiculePageSize).subscribe({
      next: (response) => {
        if (sequence !== this.vehiculeLoadSequence || this.selectedClient?.id !== clientId) return;
        this.clientVehicules = response.content ?? [];
        this.vehiculeTotal = response.totalElements ?? this.clientVehicules.length;
        this.vehiculeTotalPages = response.totalPages ?? Math.ceil(this.vehiculeTotal / this.vehiculePageSize);
        this.loadingVehicules = false;
        this.cdr.markForCheck();
      },
      error: () => {
        if (sequence !== this.vehiculeLoadSequence) return;
        this.loadingVehicules = false;
        this.vehiculesError = 'Impossible de charger les véhicules de ce client.';
        this.cdr.markForCheck();
      },
    });
  }

  onVehiclePageChange(page: number) {
    if (this.selectedClient && page >= 1 && page <= this.vehiculeTotalPages && page !== this.vehiculePage) {
      this.loadClientVehicules(this.selectedClient.id, page);
    }
  }

  // ── ARCHIVE / UNARCHIVE (direct, no modal) ────────────────────────
  archive(client: ClientListResponse) {
    this.clientService.archive(client.id).subscribe({
      next: () => {
        this.showSuccess(`Client ${client.firstName} ${client.lastName} archivé.`);
        this.loadAll();
      },
      error: (err: any) => {
        this.errorMessage = err.error?.message || err.error || 'Erreur lors de l\'archivage.';
      }
    });
  }

  unarchive(client: ClientListResponse) {
    this.clientService.unarchive(client.id).subscribe({
      next: () => {
        this.showSuccess(`Client ${client.firstName} ${client.lastName} désarchivé.`);
        this.loadAll();
      },
      error: (err: any) => {
        this.errorMessage = err.error?.message || err.error || 'Erreur lors du désarchivage.';
      }
    });
  }

  // ── RISK MODAL (hard delete) ───────────────────────────────────────
  openRiskModal(client: ClientListResponse) {
    this.riskClient = client;
    this.riskLoading = true;
    this.riskVehicleCount = 0;
    this.riskBonCount = 0;
    this.riskFactureCount = 0;
    this.showRiskModal = true;

    forkJoin({
      vehicules: this.vehiculeService.getByClient(client.id),
      bons: this.bonService.getAll({ clientId: client.id }),
      factures: this.factureService.getAll({ page: 0, size: 1, client: String(client.id) }),
    }).subscribe({
      next: ({ vehicules, bons, factures }) => {
        this.riskVehicleCount = vehicules.length;
        this.riskBonCount = bons.length;
        this.riskFactureCount = factures.totalElements;
        this.riskLoading = false;
      },
      error: () => { this.riskLoading = false; }
    });
  }

  closeRiskModal() {
    this.showRiskModal = false;
    this.riskClient = null;
  }

  confirmHardDelete() {
    if (!this.riskClient || this.saving) return;
    this.saving = true;
    this.clientService.delete(this.riskClient.id).subscribe({
      next: () => {
        this.saving = false;
        this.showSuccess(`Client ${this.riskClient!.firstName} ${this.riskClient!.lastName} supprimé définitivement.`);
        if (this.selectedClient?.id === this.riskClient!.id) this.closeDetail();
        this.closeRiskModal();
        this.loadAll();
      },
      error: (err: any) => {
        this.saving = false;
        const msg = err.error?.message || err.error || '';
        if (msg.toLowerCase().includes('constraint') || msg.toLowerCase().includes('foreign') || msg.toLowerCase().includes('reference')) {
          this.errorMessage = 'Suppression impossible : ce client possède des données liées (factures, véhicules ou bons de sortie). Archivez-le à la place.';
        } else {
          this.errorMessage = msg || 'Erreur lors de la suppression.';
        }
        this.closeRiskModal();
      }
    });
  }

  confirmArchiveFromModal() {
    if (!this.riskClient || this.saving) return;
    this.saving = true;
    this.clientService.archive(this.riskClient.id).subscribe({
      next: () => {
        this.saving = false;
        this.showSuccess(`Client ${this.riskClient!.firstName} ${this.riskClient!.lastName} archivé.`);
        this.closeRiskModal();
        this.loadAll();
      },
      error: (err: any) => {
        this.saving = false;
        this.errorMessage = err.error?.message || err.error || 'Erreur lors de l\'archivage.';
        this.closeRiskModal();
      }
    });
  }

  // ── CREATE (step 1 : client info) ──────────────────────────────
  openCreate() {
    this.createForm.reset();
    this.createForm.patchValue({ typeClient: 'PARTICULIER' });
    this.setCreateClientType('PARTICULIER');
    this.vehicleForm.reset();
    this.errorMessage = '';
    this.createStep = 1;
    this.createdClientId = null;
    this.addingVehicle = false;
    this.showCreateModal = true;
  }

  closeCreate() {
    this.showCreateModal = false;
    this.createForm.reset();
    this.vehicleForm.reset();
    this.errorMessage = '';
    this.createStep = 1;
    this.createdClientId = null;
  }

  saveCreate() {
    const fName = this.createForm.get('firstName')?.value || '';
    const lName = this.createForm.get('lastName')?.value || '';
    const companyName = this.createForm.get('raisonSociale')?.value || '';
    if (!this.createForm.get('username')?.value && (fName || companyName) && (lName || companyName)) {
      const loginBase = this.createForm.get('typeClient')?.value === 'ENTREPRISE'
        ? companyName
        : `${fName.charAt(0)}${lName}`;
      let generated = loginBase.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
      generated += Math.floor(100 + Math.random() * 900);
      this.createForm.patchValue({ username: generated });
    }

    if (this.createForm.invalid || this.saving) {
      this.createForm.markAllAsTouched();
      return;
    }
    const raw = this.createForm.getRawValue() as any;
    if (raw.password !== raw.confirmPassword) {
      this.errorMessage = 'Les mots de passe ne correspondent pas.';
      return;
    }
    this.saving = true;
    const isEnterprise = raw.typeClient === 'ENTREPRISE';
    const payload = {
      ...raw,
      email: isEnterprise ? raw.emailEntreprise : raw.email,
      phone: isEnterprise ? raw.telephoneEntreprise : raw.phone,
      type: 'CLIENT',
      ...(isEnterprise ? {
        adresse: raw.adresseEntreprise,
        emailEntreprise: raw.emailEntreprise,
        telephoneEntreprise: raw.telephoneEntreprise,
      } : {}),
    };
    this.clientService.create(payload).subscribe({
      next: (res: any) => {
        this.saving = false;
        this.errorMessage = '';
        this.page = 1;
        this.loadAll();
        this.createStep = 2;
        this.addingVehicle = false;
        this.createdClientId = res?.data?.id ?? res?.id ?? null;
      },
      error: (err: any) => { this.saving = false; this.errorMessage = this.parseError(err); }
    });
  }

  setCreateClientType(type: 'PARTICULIER' | 'ENTREPRISE') {
    this.createForm.patchValue({ typeClient: type });
    const contactFields = ['email', 'phone'];
    const enterpriseFields = ['raisonSociale', 'numeroEntreprise', 'emailEntreprise', 'telephoneEntreprise', 'adresseEntreprise'];
    for (const name of contactFields) {
      const control = this.createForm.get(name)!;
      if (type === 'PARTICULIER') {
        control.setValidators(name === 'email' ? [Validators.required, Validators.email] : Validators.required);
      } else {
        control.clearValidators();
        control.setValue('');
      }
      control.updateValueAndValidity();
    }
    for (const name of enterpriseFields) {
      const control = this.createForm.get(name)!;
      if (type === 'ENTREPRISE') {
        control.setValidators(name === 'emailEntreprise' ? [Validators.required, Validators.email] : Validators.required);
      } else {
        control.clearValidators();
        control.setValue('');
      }
      control.updateValueAndValidity();
    }
  }

  skipVehicle() {
    this.showSuccess('Client créé avec succès !');
    this.closeCreate();
    //this.loadAll();
  }

  startAddVehicle() {
    this.addingVehicle = true;
    this.vehicleForm.reset();
    this.errorMessage = '';
  }

  cancelVehicle() {
    this.addingVehicle = false;
    this.vehicleForm.reset();
    this.errorMessage = '';
  }

  saveVehicle() {
    if (this.vehicleForm.invalid || !this.createdClientId || this.saving) {
      this.vehicleForm.markAllAsTouched();
      return;
    }
    this.saving = true;
    const v = this.vehicleForm.value as any;
    this.vehiculeService.create({ ...v, clientId: this.createdClientId }).subscribe({
      next: () => {
        this.saving = false;
        this.showSuccess('Client et véhicule créés avec succès !');
        this.loadAll();
        this.closeCreate();
      },
      error: (err: any) => { this.saving = false; this.errorMessage = err.error?.message || 'Erreur lors de la création du véhicule.'; }
    });
  }

  // Ajout vehicule depuis panneau detail
  openAddVehicleFromDetail() {
    if (!this.selectedClient) return;
    this.createdClientId = this.selectedClient.id;
    this.vehicleForm.reset();
    this.errorMessage = '';
    this.addingVehicle = true;
    this.showCreateModal = true;
    this.createStep = 2;
  }

  saveVehicleFromDetail() {
    if (this.vehicleForm.invalid || !this.createdClientId || this.saving) {
      this.vehicleForm.markAllAsTouched();
      return;
    }
    this.saving = true;
    const v = this.vehicleForm.value as any;
    this.vehiculeService.create({ ...v, clientId: this.createdClientId }).subscribe({
      next: () => {
        this.saving = false;
        this.showSuccess('Véhicule ajouté avec succès !');
        this.showCreateModal = false;
        this.addingVehicle = false;
        this.vehicleForm.reset();
        this.loadAll();
        if (this.selectedClient) {
          this.vehiculePage = 1;
          this.loadClientVehicules(this.selectedClient.id, 1);
        }
      },
      error: (err: any) => { this.saving = false; this.errorMessage = err.error?.message || 'Erreur lors de la création du véhicule.'; }
    });
  }

  // ── EDIT ───────────────────────────────────────────────────────
  openEdit(client: ClientListResponse) {
    this.editingClient = client;
    this.editForm.patchValue({
      typeClient: client.typeClient ?? 'PARTICULIER',
      firstName: client.firstName,
      lastName: client.lastName,
      email: client.email,
      phone: client.phone,
      raisonSociale: client.raisonSociale ?? '',
      numeroEntreprise: client.numeroEntreprise ?? '',
      adresseEntreprise: client.adresseEntreprise ?? '',
    });
    this.setEditClientType(client.typeClient ?? 'PARTICULIER');
    this.errorMessage = '';
    this.showEditModal = true;
  }

  closeModal() {
    this.showEditModal = false;
    this.editingClient = null;
    this.editForm.reset();
    this.errorMessage = '';
  }

  saveEdit() {
    if (this.editForm.invalid || !this.editingClient || this.saving) {
      this.editForm.markAllAsTouched();
      return;
    }
    this.saving = true;
    const raw = this.editForm.getRawValue() as any;
    const payload = raw.typeClient === 'ENTREPRISE'
      ? { ...raw, emailEntreprise: raw.email, telephoneEntreprise: raw.phone }
      : raw;
    this.clientService.update(this.editingClient.id, payload as any).subscribe({
      next: () => { this.saving = false; this.showSuccess('Client modifié avec succès !'); this.closeModal(); this.loadAll(); },
      error: (err: any) => { this.saving = false; this.errorMessage = err.error?.message || 'Erreur lors de la modification.'; }
    });
  }

  setEditClientType(type: 'PARTICULIER' | 'ENTREPRISE') {
    this.editForm.patchValue({ typeClient: type });
    const requiredFields = ['raisonSociale', 'numeroEntreprise', 'adresseEntreprise'];
    for (const name of requiredFields) {
      const control = this.editForm.get(name)!;
      if (type === 'ENTREPRISE') control.setValidators(Validators.required);
      else control.clearValidators();
      control.updateValueAndValidity();
    }
  }

  // ── FIDELITE ───────────────────────────────────────────────────
  openFideleModal(client: ClientListResponse) {
    this.fideleClient = client;
    this.compteFinancier = null;
    this.fideleForm.reset({ raisonSociale: client.raisonSociale ?? '', actif: true });
    this.errorMessage = '';
    this.showFideleModal = true;
    this.clientService.getCompteFinancier(client.id).subscribe({
      next: account => {
        this.compteFinancier = account;
        this.fideleForm.patchValue({
          raisonSociale: account.raisonSociale ?? client.raisonSociale ?? '',
          echeance: account.echeanceJours ?? null,
          montantPlafondEcheance: account.plafondPeriode ?? null,
          ninea: account.ninea ?? client.numeroEntreprise ?? '',
          rccm: account.rccm ?? '',
          rib: account.rib ?? '',
          actif: account.compteExiste ? account.compteActif : true,
        });
        this.cdr.markForCheck();
      },
      error: () => { this.compteFinancier = null; }
    });
  }

  closeFideleModal() {
    this.showFideleModal = false;
    this.fideleClient = null;
    this.fideleForm.reset();
    this.errorMessage = '';
  }

  openConditionsModal(client: ClientListResponse) {
    this.conditionsClient = client;
    this.errorMessage = '';
    this.clientService.getCompteFinancier(client.id).subscribe({
      next: account => {
        this.conditionsForm.setValue({
          echeanceJours: account.echeanceJours ?? null,
          plafondPeriode: account.plafondPeriode ?? null,
        });
        this.showConditionsModal = true;
        this.cdr.markForCheck();
      },
      error: (err: any) => {
        this.errorMessage = err.error?.message || 'Impossible de charger les conditions financières.';
        this.cdr.markForCheck();
      }
    });
  }

  closeConditionsModal() {
    this.showConditionsModal = false;
    this.conditionsClient = null;
    this.conditionsForm.reset();
  }

  saveConditions() {
    if (this.conditionsForm.invalid || !this.conditionsClient || this.saving) return;
    this.saving = true;
    const value = this.conditionsForm.getRawValue();
    const clientId = this.conditionsClient.id;
    this.clientService.updateConditionsFinancieres(this.conditionsClient.id, {
      echeanceJours: value.echeanceJours,
      plafondPeriode: value.plafondPeriode,
    }).subscribe({
      next: () => {
        this.saving = false;
        this.showSuccess(`Conditions de paiement mises à jour pour ${this.conditionsClient?.firstName ?? 'le client'}.`);
        this.closeConditionsModal();
        this.loadAll();
        if (this.selectedClient?.id === clientId) this.loadSituationFinanciere(clientId);
      },
      error: (err: any) => {
        this.saving = false;
        this.errorMessage = err.error?.message || err.error || 'Impossible de mettre à jour les conditions financières.';
      }
    });
  }

  saveFidele() {
    if (this.fideleForm.invalid || !this.fideleClient || this.saving) return;
    this.saving = true;
    const raw = this.fideleForm.getRawValue();
    const id = this.fideleClient.id;
    const payload: CompteFinancierPayload = {
      raisonSociale: raw.raisonSociale!.trim(),
      ninea: raw.ninea!.trim(),
      echeanceJours: Number(raw.echeance),
      plafondPeriode: Number(raw.montantPlafondEcheance),
      rccm: raw.rccm!.trim(),
      rib: raw.rib!.trim(),
      actif: raw.actif ?? true,
    };
    this.clientService.configurerCompteFinancier(id, payload).subscribe({
      next: () => {
        this.saving = false;
        this.showSuccess(`Compte entreprise enregistré pour ${this.fideleClient?.firstName ?? 'le client'}.`);
        this.closeFideleModal();
        this.loadAll();
        if (this.selectedClient?.id === id) this.loadSituationFinanciere(id);
      },
      error: (err: any) => {
        this.saving = false;
        this.errorMessage = err.error?.message || 'Erreur lors de la mise à jour de fidélité.';
      }
    });
  }

  openRemiseModal(client: ClientListResponse) {
    this.remiseClient = client;
    this.remiseForm.setValue({ montantRemise: client.montantRemise ?? 0 });
    this.errorMessage = '';
    this.showRemiseModal = true;
  }

  closeRemiseModal() {
    this.showRemiseModal = false;
    this.remiseClient = null;
    this.remiseForm.reset({ montantRemise: 0 });
  }

  saveRemise() {
    if (this.remiseForm.invalid || !this.remiseClient || this.saving) return;
    this.saving = true;
    this.clientService.configurerRemise(this.remiseClient.id, Number(this.remiseForm.get('montantRemise')?.value)).subscribe({
      next: () => {
        this.saving = false;
        this.showSuccess(`Remise client mise à jour pour ${this.remiseClient?.firstName ?? 'le client'}.`);
        this.closeRemiseModal();
        this.loadAll();
      },
      error: (err: any) => {
        this.saving = false;
        this.errorMessage = err.error?.message || 'Impossible de mettre à jour la remise client.';
      }
    });
  }

  openPortefeuilleModal(client: ClientListResponse) {
    this.portefeuilleClient = client;
    this.portefeuille = null;
    this.portefeuilleForm.reset({ montant: null, modePaiement: 'ESPECE', commentaire: '' });
    this.errorMessage = '';
    this.showPortefeuilleModal = true;
    this.clientService.getPortefeuille(client.id).subscribe({
      next: response => { this.portefeuille = response; this.cdr.markForCheck(); },
      error: (err: any) => {
        this.errorMessage = err.error?.message || 'Impossible de charger le solde prépayé.';
        this.cdr.markForCheck();
      }
    });
  }

  closePortefeuilleModal() {
    this.showPortefeuilleModal = false;
    this.portefeuilleClient = null;
    this.portefeuille = null;
    this.portefeuilleForm.reset({ montant: null, modePaiement: 'ESPECE', commentaire: '' });
  }

  alimenterPortefeuille() {
    if (this.portefeuilleForm.invalid || !this.portefeuilleClient || this.saving) return;
    this.saving = true;
    const value = this.portefeuilleForm.getRawValue();
    this.clientService.alimenterPortefeuille(this.portefeuilleClient.id, {
      montant: Number(value.montant), modePaiement: value.modePaiement ?? 'ESPECE',
      commentaire: value.commentaire?.trim() || undefined,
    }).subscribe({
      next: response => {
        this.portefeuille = response;
        this.portefeuilleForm.reset({ montant: null, modePaiement: 'ESPECE', commentaire: '' });
        this.saving = false;
        this.showSuccess('Versement enregistré sur le reçu client.');
        this.cdr.markForCheck();
      },
      error: (err: any) => {
        this.saving = false;
        this.errorMessage = err.error?.message || 'Impossible d’alimenter le solde prépayé.';
      }
    });
  }

  async retirerFidele(client: ClientListResponse) {
    if (this.saving) return;
    if (!await this.confirmation.confirm(`Voulez-vous retirer le statut fidèle de ${client.firstName} ${client.lastName} ?`)) return;
    
    this.saving = true;
    this.clientService.retirerFidele(client.id).subscribe({
      next: () => {
        this.saving = false;
        this.showSuccess(`Le statut fidèle a été retiré.`);
        this.loadAll();
      },
      error: (err: any) => {
        this.saving = false;
        this.errorMessage = err.error?.message || 'Erreur lors du retrait du statut.';
      }
    });
  }

  parseError(err: any): string {
    const raw: string = err?.error?.message ?? (typeof err?.error === 'string' ? err.error : '');
    if (!raw) return 'Une erreur est survenue.';
    const lower = raw.toLowerCase();
    if (lower.includes('email') && (lower.includes('déjà') || lower.includes('already') || lower.includes('duplicate') || lower.includes('unique'))) return 'Cet email est déjà utilisé par un autre compte.';
    if ((lower.includes('username') || lower.includes('identifiant')) && (lower.includes('déjà') || lower.includes('already'))) return "Cet identifiant est déjà utilisé par un autre compte.";
    if (lower.includes('phone') || lower.includes('téléphone')) return 'Ce numéro de téléphone est déjà utilisé.';
    if (lower.includes('matricule')) return 'Ce matricule est déjà utilisé.';
    if (lower.includes('duplicate') || lower.includes('unique') || lower.includes('constraint') || lower.includes('23505')) return 'Une valeur unique (email, identifiant ou téléphone) est déjà utilisée.';
    if (raw.length < 200 && !raw.includes('Exception') && !raw.includes('Statement')) return raw;
    return 'Une erreur est survenue lors de la création.';
  }

  private showSuccess(msg: string) {
    this.successMessage = msg;
    this.errorMessage = '';
    setTimeout(() => this.successMessage = '', 3500);
  }

  get canHardDelete(): boolean {
    return this.riskVehicleCount === 0 && this.riskBonCount === 0 && this.riskFactureCount === 0;
  }

  get peutConfigurerRemise(): boolean {
    const role = this.authService.getRole()?.replace(/^ROLE_/, '').toUpperCase();
    return role === 'MASTER' || role === 'SUPER_AGENT';
  }

  get peutConfigurerConditionsFinancieres(): boolean {
    return this.peutConfigurerRemise;
  }

  get peutVoirHistoriqueReparation(): boolean {
    const role = this.authService.getRole()?.replace(/^ROLE_/, '').toUpperCase();
    return ['AGENT', 'SUPER_AGENT', 'MASTER', 'CHEF_ATELIER'].includes(role ?? '');
  }

  get fCreate() { return this.createForm.controls; }
  get fEdit() { return this.editForm.controls; }
  get fVehicle() { return this.vehicleForm.controls; }
  get fFidele() { return this.fideleForm.controls; }
}
