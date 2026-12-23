import { SkeletonComponent } from '../../shared/components/skeleton/skeleton.component';
import { Component, inject, OnInit, ChangeDetectorRef, HostListener } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { RendezVousService } from './rendezvous.service';
import { ClientService } from '../clients/client.service';
import { VehiculeService } from '../vehicules/vehicule.service';
import {
  RendezVous, RendezVousStatus, ClientModel, VehiculeModel, CreateRendezVousRequest,
  QuotaDerogationRequest, extractContent, extractPage
} from '../../shared/models/index';
import { AuthService } from '../../core/services/auth.service';
import { AlertComponent } from '../../shared/components/alert/alert.component';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';
import { DatePipe } from '@angular/common';
import { SearchableSelectComponent } from '../../shared/components/searchable-select/searchable-select.component';
import { PhoneInputComponent } from '../../shared/components/phone-input/phone-input.component';
import { toWhatsAppNumber } from '../../shared/config/public-contact';
import {
  LucideSearch, LucideX, LucideCalendar, LucideCheck, LucideFileText, LucidePlus, LucideUser, LucideLock
} from '@lucide/angular';

@Component({
  selector: 'app-rendezvous',
  standalone: true,
  imports: [
    SkeletonComponent,
    DatePipe,
    ReactiveFormsModule, AlertComponent, PaginationComponent, SearchableSelectComponent, PhoneInputComponent,
    LucideSearch, LucideX, LucideCalendar, LucideCheck, LucideFileText, LucidePlus, LucideUser, LucideLock
  ],
  templateUrl: './rendezvous.component.html',
})
export class RendezVousComponent implements OnInit {
  canUse(action: string): boolean {
    return this.authService.hasPermission(action.includes(':') ? action.slice(1) : 'APPOINTMENT_' + action);
  }

  private cdr = inject(ChangeDetectorRef);
  private service = inject(RendezVousService);
  private clientService = inject(ClientService);
  private vehiculeService = inject(VehiculeService);
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private authService = inject(AuthService);

  rdvs: RendezVous[] = [];
  filtered: RendezVous[] = [];
  clients: ClientModel[] = [];
  vehicules: VehiculeModel[] = [];
  clientVehicules: VehiculeModel[] = [];

  formatVehicule = (v: VehiculeModel): string => {
    if (!v) return '';
    const immat = v.immatriculation || '';
    const details = `${v.marque || ''} ${v.modele || ''}`.trim();
    return details ? `${immat} — ${details}` : immat;
  };

  editedDate = '';

  loading = true;
  saving = false;
  showStatutModal = false;
  showValiderModal = false;
  showCreateModal = false;
  editingRdv: RendezVous | null = null;

  clientOpen = false;
  clientFilter = '';
  openMotifRdvId: number | null = null;

  toggleMotifDropdown(id: number, event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    this.openMotifRdvId = this.openMotifRdvId === id ? null : id;
    this.cdr.markForCheck();
  }

  isMotifOpen(id: number): boolean {
    return this.openMotifRdvId === id;
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.openMotifRdvId !== null) {
      this.openMotifRdvId = null;
      this.cdr.markForCheck();
    }
    // Ferme la liste des clients quand on clique en dehors du champ de recherche
    const target = event.target as HTMLElement | null;
    if (this.clientOpen && !target?.closest('.client-picker')) {
      this.clientOpen = false;
      this.cdr.markForCheck();
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.clientOpen) {
      this.clientOpen = false;
      this.cdr.markForCheck();
    }
  }

  searchText = '';
  filterStatut: RendezVousStatus | '' = '';
  private searchTimeout: any;

  page = 1;
  pageSize = 10;
  totalElements = 0;
  totalPages = 1;
  successMessage = '';
  errorMessage = '';
  modalErrorMessage = '';
  modalSuccessMessage = '';
  showQuotaDerogations = false;
  loadingQuotaDerogations = false;
  processingQuotaId: number | null = null;
  quotaDerogations: QuotaDerogationRequest[] = [];
  quotaDerogationError = '';
  decisionReasons: Record<number, string> = {};
  quotaPage = 0;
  quotaPageSize = 20;
  quotaTotalPages = 1;
  quotaTotalElements = 0;
  clientPhone = '';
  whatsappFallbackUrl = '';
  whatsappNotice = '';
  showQuickClientForm = false;
  showQuickVehicleForm = false;
  quickClientError = '';
  quickVehicleError = '';
  creatingQuickClient = false;
  creatingQuickVehicle = false;
  quickClientForm: FormGroup = this.fb.group({
    firstName: ['', Validators.required], lastName: ['', Validators.required],
    phone: ['', Validators.required], email: ['', [Validators.required, Validators.email]], adresse: [''],
  });
  quickVehicleForm: FormGroup = this.fb.group({
    immatriculation: ['', Validators.required], marque: ['', Validators.required], modele: ['', Validators.required],
    annee: [null], kilometrage: [null], numeroChassis: [''],
  });

  readonly statutOptions: { value: RendezVousStatus; label: string }[] = [
    { value: 'EN_ATTENTE', label: 'En attente' },
    { value: 'CONFIRME',   label: 'En cours (Confirmé)' },
    { value: 'TERMINE',    label: 'Fiche atelier créée' },
    { value: 'ANNULE',     label: 'Annulé' },
  ];

  readonly quickMotifs = [
    'Entretien périodique & Vidange',
    'Diagnostic panne / Voyant moteur',
    'Freinage & Sécurité',
    'Climatisation / Chauffage',
    'Courroie de distribution',
    'Révision générale',
    'Parallélisme / Pneumatiques',
  ];

  statutForm: FormGroup = this.fb.group({
    statut:      ['', Validators.required],
    commentaire: [''],
    motifAnnulation: [''],
  });

  createForm: FormGroup = this.fb.group({
    clientId:       [null as number | null, Validators.required],
    vehiculeId:     [null as number | null],
    dateRendezVous: ['', Validators.required],
    motif:          ['', [Validators.required, Validators.minLength(3)]],
    statut:         ['EN_ATTENTE', Validators.required],
    commentaire:    [''],
  });

  loadingClients = false;
  selectedClientObj: ClientModel | null = null;
  private clientSearchDebounce: any;

  ngOnInit() {
    this.load();
    this.loadClientsAndVehicles();
    if (this.isSuperAgent) this.loadQuotaDerogations();

    this.route.queryParams.subscribe(params => {
      if (params['action'] === 'new') {
        this.openCreate();
      }
    });
  }

  get isSuperAgent(): boolean {
    return this.authService.hasRole('ROLE_SUPER_AGENT');
  }

  toggleQuotaDerogations(): void {
    this.showQuotaDerogations = !this.showQuotaDerogations;
    if (this.showQuotaDerogations) this.loadQuotaDerogations();
  }

  loadQuotaDerogations(page = this.quotaPage): void {
    if (!this.isSuperAgent) return;
    this.quotaPage = Math.max(0, page);
    this.loadingQuotaDerogations = true;
    this.quotaDerogationError = '';
    this.service.getPendingQuotaDerogations(this.quotaPage, this.quotaPageSize).subscribe({
      next: response => {
        if (response.totalPages > 0 && this.quotaPage >= response.totalPages) {
          this.loadQuotaDerogations(response.totalPages - 1);
          return;
        }
        this.quotaDerogations = extractContent<QuotaDerogationRequest>(response);
        this.quotaTotalPages = Math.max(1, response.totalPages || 1);
        this.quotaTotalElements = response.totalElements ?? this.quotaDerogations.length;
        this.quotaPage = response.currentPage ?? this.quotaPage;
        this.loadingQuotaDerogations = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.quotaDerogationError = 'Impossible de charger les demandes de dérogation.';
        this.loadingQuotaDerogations = false;
        this.cdr.markForCheck();
      },
    });
  }

  setDecisionReason(id: number, event: Event): void {
    this.decisionReasons[id] = (event.target as HTMLTextAreaElement).value;
  }

  private validDecisionReason(id: number): boolean {
    if ((this.decisionReasons[id] ?? '').trim().length < 3) {
      this.quotaDerogationError = 'Saisissez un motif d’au moins 3 caractères avant de décider.';
      return false;
    }
    this.quotaDerogationError = '';
    return true;
  }

  approveQuotaDerogation(request: QuotaDerogationRequest): void {
    if (!this.isSuperAgent || this.processingQuotaId !== null || !this.validDecisionReason(request.id)) return;
    this.processingQuotaId = request.id;
    const reason = this.decisionReasons[request.id].trim();
    this.service.approveQuotaDerogation(request.id, reason).subscribe({
      next: appointment => {
        this.processingQuotaId = null;
        delete this.decisionReasons[request.id];
        this.successMessage = `Dérogation approuvée. Le rendez-vous ${appointment.numero || '#' + appointment.id} est créé.`;
        this.loadQuotaDerogations();
        this.load();
        this.cdr.markForCheck();
      },
      error: (err: any) => {
        this.processingQuotaId = null;
        this.quotaDerogationError = err.error?.message || 'Impossible d’approuver cette demande.';
        this.cdr.markForCheck();
      },
    });
  }

  rejectQuotaDerogation(request: QuotaDerogationRequest): void {
    if (!this.isSuperAgent || this.processingQuotaId !== null || !this.validDecisionReason(request.id)) return;
    this.processingQuotaId = request.id;
    const reason = this.decisionReasons[request.id].trim();
    this.service.rejectQuotaDerogation(request.id, reason).subscribe({
      next: () => {
        this.processingQuotaId = null;
        delete this.decisionReasons[request.id];
        this.successMessage = 'La demande de dérogation a été refusée et le client en a été informé.';
        this.loadQuotaDerogations();
        this.cdr.markForCheck();
      },
      error: (err: any) => {
        this.processingQuotaId = null;
        this.quotaDerogationError = err.error?.message || 'Impossible de refuser cette demande.';
        this.cdr.markForCheck();
      },
    });
  }

  formatQuotaAmount(amount: number | null): string {
    return amount === null ? '—' : new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(amount);
  }

  loadClients(keyword: string = '') {
    this.loadingClients = true;
    const params: any = { page: 0, size: 10 };
    if (keyword && keyword.trim()) {
      params.keyword = keyword.trim();
    }
    this.clientService.getAll(params).subscribe({
      next: (res) => {
        this.clients = extractContent<ClientModel>(res);
        this.loadingClients = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loadingClients = false;
        this.cdr.markForCheck();
      }
    });
  }

  onClientSearch(keyword: string) {
    this.clientFilter = keyword;
    this.clientOpen = true;
    clearTimeout(this.clientSearchDebounce);
    this.clientSearchDebounce = setTimeout(() => {
      this.loadClients(keyword);
    }, 300);
  }

  loadClientsAndVehicles() {
    this.loadClients('');

    this.vehiculeService.getAll().subscribe({
      next: (res) => {
        this.vehicules = extractContent<VehiculeModel>(res);
        this.cdr.markForCheck();
      },
      error: () => {}
    });
  }

  load() {
    this.loading = true;
    this.cdr.markForCheck();
    this.service.getAll({
      page: this.page - 1,
      size: this.pageSize,
      keyword: this.searchText ? this.searchText.trim() : undefined,
      statut: this.filterStatut || undefined,
    }).subscribe({
      next: data => {
        this.rdvs = extractContent<RendezVous>(data);
        this.filtered = this.rdvs;
        const pageInfo = extractPage<RendezVous>(data);
        if (pageInfo) {
          this.totalElements = pageInfo.totalElements ?? this.rdvs.length;
          this.totalPages = pageInfo.totalPages ?? Math.max(1, Math.ceil(this.totalElements / this.pageSize));
        } else {
          this.totalElements = this.rdvs.length;
          this.totalPages = Math.max(1, Math.ceil(this.totalElements / this.pageSize));
        }
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.rdvs = [];
        this.filtered = [];
        this.totalElements = 0;
        this.totalPages = 1;
        this.loading = false;
        this.cdr.markForCheck();
      },
    });
  }

  onSearch(e: Event) {
    this.searchText = (e.target as HTMLInputElement).value;
    clearTimeout(this.searchTimeout);
    this.searchTimeout = setTimeout(() => {
      this.page = 1;
      this.load();
    }, 300);
  }

  onStatutFilter(e: Event) {
    this.filterStatut = (e.target as HTMLSelectElement).value as RendezVousStatus | '';
    this.page = 1;
    this.load();
  }

  // ─── Création de RDV ──────────────────────────────
  get clientLabel(): string {
    if (this.selectedClientObj) {
      return `${this.selectedClientObj.firstName} ${this.selectedClientObj.lastName}`;
    }
    const id = this.createForm.get('clientId')?.value;
    if (!id) return '';
    const c = this.clients.find(x => x.id === Number(id));
    return c ? `${c.firstName} ${c.lastName}` : '';
  }

  get selectedClient(): ClientModel | undefined {
    if (this.selectedClientObj) return this.selectedClientObj;
    const id = this.createForm.get('clientId')?.value;
    if (!id) return undefined;
    return this.clients.find(x => x.id === Number(id));
  }

  get filteredClients(): ClientModel[] {
    return this.clients;
  }

  loadingClientVehicules = false;

  selectClient(c: ClientModel, isNew = false) {
    this.selectedClientObj = c;
    this.clientPhone = c.phone || '';
    this.createForm.patchValue({ clientId: c.id, vehiculeId: null });
    this.clientFilter = '';
    this.clientOpen = false;
    if (isNew) {
      // Client tout juste créé : aucun véhicule, inutile d'interroger le serveur
      this.clientVehicules = [];
      this.loadingClientVehicules = false;
      this.cdr.markForCheck();
      return;
    }
    this.loadingClientVehicules = true;
    this.clientVehicules = [];

    this.vehiculeService.getByClient(c.id).subscribe({
      next: (res) => {
        this.clientVehicules = extractContent<VehiculeModel>(res);
        this.loadingClientVehicules = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.clientVehicules = this.vehicules.filter(v => v.client?.id === c.id || (v as any).clientId === c.id);
        this.loadingClientVehicules = false;
        this.cdr.markForCheck();
      }
    });
    this.cdr.markForCheck();
  }

  clearClient() {
    this.selectedClientObj = null;
    this.createForm.patchValue({ clientId: null, vehiculeId: null });
    this.clientVehicules = [];
    this.loadingClientVehicules = false;
    this.clientFilter = '';
    this.clientOpen = true;
    this.loadClients('');
    this.cdr.markForCheck();
  }

  selectMotif(m: string) {
    this.createForm.patchValue({ motif: m });
  }

  openQuickClientForm(): void {
    this.quickClientError = '';
    this.quickClientForm.reset();
    this.showQuickClientForm = true;
  }

  createQuickClient(): void {
    if (this.creatingQuickClient) return;
    if (this.quickClientForm.invalid) {
      this.quickClientForm.markAllAsTouched();
      return;
    }
    this.quickClientError = '';
    this.creatingQuickClient = true;
    const raw = this.quickClientForm.getRawValue();
    this.clientService.create({ ...raw, password: '', typeClient: 'PARTICULIER' }).subscribe({
      next: (created: any) => {
        const client = created as ClientModel;
        this.clients = [client, ...this.clients.filter(c => c.id !== client.id)];
        this.creatingQuickClient = false;
        this.showQuickClientForm = false;
        this.selectClient(client, true);
      },
      error: (err: any) => {
        this.creatingQuickClient = false;
        this.quickClientError = err.error?.message || "Impossible de créer le client.";
        this.cdr.markForCheck();
      },
    });
  }

  createQuickVehicle(): void {
    if (this.quickVehicleForm.invalid || !this.selectedClient) {
      this.quickVehicleForm.markAllAsTouched();
      return;
    }
    if (this.creatingQuickVehicle) return;
    this.quickVehicleError = '';
    this.creatingQuickVehicle = true;
    const raw = this.quickVehicleForm.getRawValue();
    this.vehiculeService.create({
      immatriculation: String(raw.immatriculation).trim().toUpperCase(),
      marque: String(raw.marque).trim(), modele: String(raw.modele).trim(),
      annee: raw.annee ? Number(raw.annee) : null,
      kilometrage: raw.kilometrage !== null && raw.kilometrage !== '' ? Number(raw.kilometrage) : null,
      numeroChassis: raw.numeroChassis?.trim() || null,
      clientId: this.selectedClient.id,
    }).subscribe({
      next: created => {
        this.clientVehicules = [created, ...this.clientVehicules.filter(v => v.id !== created.id)];
        this.createForm.patchValue({ vehiculeId: created.id });
        this.creatingQuickVehicle = false;
        this.showQuickVehicleForm = false;
        this.cdr.markForCheck();
      },
      error: (err: any) => {
        this.creatingQuickVehicle = false;
        this.quickVehicleError = err.error?.message || "Impossible de créer le véhicule.";
        this.cdr.markForCheck();
      },
    });
  }

  get minDate(): string {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  openCreate() {
    this.createForm.reset({
      clientId: null,
      vehiculeId: null,
      dateRendezVous: this.getDefaultDate(),
      motif: '',
      statut: 'EN_ATTENTE',
      commentaire: '',
    });
    this.selectedClientObj = null;
    this.clientFilter = '';
    this.clientOpen = false;
    this.clientVehicules = [];
    this.showQuickClientForm = false;
    this.showQuickVehicleForm = false;
    this.quickClientError = '';
    this.quickVehicleError = '';
    this.creatingQuickClient = false;
    this.creatingQuickVehicle = false;
    this.loadingClientVehicules = false;
    this.modalErrorMessage = '';
    this.showCreateModal = true;
    this.loadClients('');
  }

  closeCreate() {
    this.showCreateModal = false;
    this.modalErrorMessage = '';
    this.clientOpen = false;
    this.showQuickClientForm = false;
    this.showQuickVehicleForm = false;
  }

  private getDefaultDate(): string {
    const d = new Date(Date.now() + 30 * 60 * 1000);
    return this.toDatetimeLocal(d.toISOString());
  }

  saveCreate() {
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      this.modalErrorMessage = 'Veuillez remplir tous les champs obligatoires correctement.';
      return;
    }

    if (this.createForm.value.dateRendezVous && this.createForm.value.dateRendezVous < this.minDate) {
      this.modalErrorMessage = 'La date du rendez-vous ne peut pas être dans le passé.';
      return;
    }

    this.saving = true;
    this.modalErrorMessage = '';
    const raw = this.createForm.value;

    const payload: CreateRendezVousRequest = {
      clientId: Number(raw.clientId),
      vehiculeId: raw.vehiculeId ? Number(raw.vehiculeId) : null,
      dateRendezVous: new Date(raw.dateRendezVous).toISOString(),
      motif: raw.motif.trim(),
      statut: raw.statut || 'EN_ATTENTE',
      commentaire: raw.commentaire?.trim() || null,
    };

    this.service.create(payload).subscribe({
      next: (result) => {
        this.saving = false;
        this.closeCreate();
        if (result.type === 'DEROGATION_EN_ATTENTE') {
          this.notify(result.message);
          if (this.isSuperAgent) this.loadQuotaDerogations();
        } else if (result.rendezVous) {
          this.load();
          this.openWhatsApp(result.rendezVous);
          this.notify('Rendez-vous créé avec succès.');
        } else {
          this.notify('La réponse du serveur ne contient pas le rendez-vous attendu.');
        }
      },
      error: (err: any) => {
        this.saving = false;
        this.modalErrorMessage = err.error?.message || err.error || 'Erreur lors de la création du rendez-vous.';
        this.cdr.markForCheck();
      }
    });
  }

  // ─── Statut & Validation Modals ──────────────────────────────
  openStatut(rdv: RendezVous) {
    this.editingRdv = rdv;
    this.modalErrorMessage = '';
    this.modalSuccessMessage = '';
    this.statutForm.patchValue({ statut: rdv.statut === 'REFUSE' ? 'ANNULE' : rdv.statut, commentaire: rdv.commentaire ?? '', motifAnnulation: rdv.motifAnnulation ?? '' });
    this.showStatutModal = true;
    this.clientPhone = rdv.clientPhone || '';
  }

  isValiderAction = true;

  openValider(rdv: RendezVous) {
    this.isValiderAction = true;
    this.editingRdv = rdv;
    this.editedDate = this.toDatetimeLocal(rdv.dateRendezVous);
    this.modalErrorMessage = '';
    this.modalSuccessMessage = '';
    this.showValiderModal = true;
    this.clientPhone = rdv.clientPhone || '';
  }

  openEditDate(rdv: RendezVous) {
    this.isValiderAction = false;
    this.editingRdv = rdv;
    this.editedDate = this.toDatetimeLocal(rdv.dateRendezVous);
    this.modalErrorMessage = '';
    this.modalSuccessMessage = '';
    this.showValiderModal = true;
    this.clientPhone = rdv.clientPhone || '';
  }

  onDateChange(e: Event) {
    this.editedDate = (e.target as HTMLInputElement).value;
  }

  closeModals() {
    this.showStatutModal = false;
    this.showValiderModal = false;
    this.showCreateModal = false;
    this.editingRdv = null;
    this.modalErrorMessage = '';
    this.modalSuccessMessage = '';
  }

  saveStatut() {
    if (!this.editingRdv || this.statutForm.invalid) return;
    this.saving = true;
    this.modalErrorMessage = '';
    const { statut, commentaire, motifAnnulation } = this.statutForm.value;
    if (statut === 'ANNULE' && !String(motifAnnulation ?? '').trim()) {
      this.saving = false;
      this.modalErrorMessage = "Le motif est obligatoire pour annuler le rendez-vous.";
      return;
    }
    this.service.updateStatut(this.editingRdv.id, statut, commentaire || undefined,
      statut === 'ANNULE' ? String(motifAnnulation).trim() : undefined).subscribe({
      next: (updated) => {
        this.closeModals();
        this.load();
        this.openWhatsApp(updated, String(motifAnnulation || ''));
        this.notify('Statut mis à jour.');
      },
      error: (err: any) => {
        this.saving = false;
        this.modalErrorMessage = err.error?.message || 'Erreur lors de la mise à jour.';
      },
    });
  }

  saveValider() {
    if (!this.editingRdv) return;
    if (this.editedDate && this.editedDate < this.minDate) {
      this.modalErrorMessage = 'La date du rendez-vous ne peut pas être dans le passé.';
      return;
    }
    this.saving = true;
    this.modalErrorMessage = '';
    const shouldNotifyWhatsApp = this.isValiderAction && this.editingRdv.statut === 'EN_ATTENTE';

    const doValider = () => {
      this.service.valider(this.editingRdv!.id).subscribe({
        next: (updated) => {
          this.closeModals();
          this.load();
          this.openWhatsApp(updated);
          this.notify('Rendez-vous confirmé.');
        },
        error: (err: any) => {
          this.saving = false;
          this.modalErrorMessage = err.error?.message || 'Erreur lors de la confirmation.';
        },
      });
    };

    const dateChanged = !!this.editedDate && !!this.editingRdv &&
      new Date(this.editedDate).getTime() !== new Date(this.editingRdv.dateRendezVous).getTime();

    if (dateChanged) {
      const isoDate = new Date(this.editedDate).toISOString();
      this.service.updateDate(this.editingRdv.id, isoDate).subscribe({
        next: (updated) => {
          if (this.isValiderAction && this.editingRdv?.statut === 'EN_ATTENTE') {
            doValider();
          } else {
            this.closeModals();
            this.load();
            this.openWhatsApp(updated, '', true);
            this.notify('Date du rendez-vous modifiée avec succès.');
          }
        },
        error: (err: any) => {
          this.saving = false;
          this.modalErrorMessage = err.error?.message || 'Erreur lors de la mise à jour de la date.';
        },
      });
    } else {
      if (this.isValiderAction && this.editingRdv?.statut === 'EN_ATTENTE') {
        doValider();
      } else {
        this.closeModals();
        this.notify('Aucune modification de date à enregistrer.');
      }
    }
  }

  isRdvTodayOrPast(dateStr: string): boolean {
    if (!dateStr) return false;
    const rdv = new Date(dateStr);
    const now = new Date();
    const rdvMidnight = new Date(rdv.getFullYear(), rdv.getMonth(), rdv.getDate()).getTime();
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return todayMidnight >= rdvMidnight;
  }

  canCreateFiche(rdv: RendezVous): boolean {
    if (rdv.vehiculeActif === false) return false;
    if (rdv.hasFicheAtelier || rdv.statut === 'TERMINE') return false;
    if (rdv.statut !== 'CONFIRME') return false;
    return this.isRdvTodayOrPast(rdv.dateRendezVous);
  }

  activerVehicule(rdv: RendezVous): void {
    if (!rdv.vehiculeId || rdv.vehiculeActif) return;
    this.vehiculeService.activer(rdv.vehiculeId).subscribe({
      next: () => {
        this.successMessage = `Le véhicule ${rdv.vehiculeImmatriculation || ''} est maintenant actif.`;
        this.load();
      },
      error: (err: any) => {
        this.errorMessage = err.error?.message || "Impossible d'activer ce véhicule.";
        this.cdr.markForCheck();
      }
    });
  }

  notifyNotToday(rdv: RendezVous) {
    const formatted = new Date(rdv.dateRendezVous).toLocaleDateString('fr-FR');
    this.notifyError(`Impossible de générer la fiche atelier avant le jour du rendez-vous (${formatted}).`);
  }

  formatRdvDateShort(dateStr: string): string {
    if (!dateStr) return '';
    return new Date(dateStr).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
  }

  createFicheAtelier(rdv: RendezVous) {
    if (!this.canCreateFiche(rdv)) {
      if (!this.isRdvTodayOrPast(rdv.dateRendezVous)) {
        this.notifyNotToday(rdv);
      } else {
        this.notifyError("Ce rendez-vous n'est pas éligible pour créer une fiche atelier.");
      }
      return;
    }
    this.router.navigate(['/app/admin/fiches-atelier/new', rdv.id]);
  }

  cancelRdv(rdv: RendezVous) {
    this.editingRdv = rdv;
    this.statutForm.reset({ statut: 'ANNULE', commentaire: '', motifAnnulation: '' });
    this.modalErrorMessage = '';
    this.showStatutModal = true;
    this.clientPhone = rdv.clientPhone || '';
  }

  private openWhatsApp(rdv: RendezVous, reason = '', dateModified = false): void {
    const phone = toWhatsAppNumber(this.clientPhone);
    if (!phone) {
      this.whatsappNotice = 'Le changement est enregistré, mais aucun numéro de téléphone client ne permet de préparer le message WhatsApp.';
      this.whatsappFallbackUrl = '';
      return;
    }
    const date = new Date(rdv.dateRendezVous).toLocaleString('fr-FR');
    const isCancellation = rdv.statut === 'ANNULE' || rdv.statut === 'REFUSE';
    const message = isCancellation
      ? `Votre rendez-vous prévu à la date du ${date} a été annulé pour motif de ${reason || rdv.motifAnnulation || 'motif communiqué par notre équipe'}.`
      : dateModified
        ? `La date de votre rendez-vous a été modifiée au ${date}.`
        : rdv.statut === 'EN_ATTENTE'
          ? `Votre demande de rendez-vous prévue à la date du ${date} est enregistrée et en attente de confirmation.`
          : `Votre rendez-vous prévu à la date du ${date} a été confirmé.`;
    this.whatsappFallbackUrl = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
    this.whatsappNotice = 'Message WhatsApp préparé. Vérifiez-le puis appuyez sur Envoyer dans WhatsApp.';
  }

  get paged(): RendezVous[] {
    return Array.isArray(this.filtered) ? this.filtered : [];
  }

  onPageChange(p: number) {
    this.page = p;
    this.load();
  }

  prevPage() {
    if (this.page > 1) {
      this.page--;
      this.load();
    }
  }

  nextPage() {
    if (this.page < this.totalPages) {
      this.page++;
      this.load();
    }
  }

  formatDateTime(d: string): string {
    return new Date(d).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
  }

  statutLabel(s: RendezVousStatus): string {
    if (s === 'REFUSE') return 'Annulé';
    return this.statutOptions.find(o => o.value === s)?.label ?? s;
  }

  statutClass(s: RendezVousStatus): string {
    const map: Record<RendezVousStatus, string> = {
      EN_ATTENTE: 'bg-red-100 text-red-700',
      CONFIRME:   'bg-orange-100 text-orange-700',
      TERMINE:    'bg-green-100 text-green-700',
      REFUSE:     'bg-gray-100 text-gray-500',
      ANNULE:     'bg-gray-100 text-gray-500',
    };
    return map[s] ?? '';
  }

  getStatutLabel(rdv: RendezVous): string {
    if (rdv.hasFicheAtelier || rdv.statut === 'TERMINE') {
      return 'Fiche atelier créée';
    }
    return this.statutLabel(rdv.statut);
  }

  getStatutClass(rdv: RendezVous): string {
    if (rdv.hasFicheAtelier || rdv.statut === 'TERMINE') {
      return this.statutClass('TERMINE');
    }
    return this.statutClass(rdv.statut);
  }

  private notify(msg: string) {
    this.saving = false;
    this.successMessage = msg;
    setTimeout(() => this.successMessage = '', 3500);
  }

  private notifyError(msg: string) {
    this.saving = false;
    this.errorMessage = msg;
    setTimeout(() => this.errorMessage = '', 3500);
  }

  private toDatetimeLocal(iso: string): string {
    if (!iso) return '';
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
}
