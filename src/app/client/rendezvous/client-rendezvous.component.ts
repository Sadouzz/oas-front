import { SkeletonComponent } from '../../shared/components/skeleton/skeleton.component';
import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ClientRendezVousService } from './client-rendezvous.service';
import { ClientPortalService } from '../layout/client-portal.service';
import { ClientVehiculeService } from '../vehicules/client-vehicule.service';
import { RendezVous, RendezVousStatus, extractContent } from '../../shared/models';
import {
  ClientBookingContextVehicule, ClientBookingContextGarage, ClientReservationBookingStatus
} from '../models';
import { AlertComponent } from '../../shared/components/alert/alert.component';
import { StatusBadgeComponent, BadgeTone } from '../ui/status-badge/status-badge.component';
import { ModalComponent } from '../ui/modal/modal.component';
import { VehicleAvatarComponent } from '../ui/vehicle-avatar/vehicle-avatar.component';

type SortOrder = 'recent' | 'ancien';

const STATUT_LABELS: Record<RendezVousStatus, string> = {
  EN_ATTENTE: 'En attente',
  CONFIRME: 'Confirmé',
  REFUSE: 'Annulé',
  ANNULE: 'Annulé',
  TERMINE: 'Terminé',
};

const STATUT_TONES: Record<RendezVousStatus, BadgeTone> = {
  EN_ATTENTE: 'pending',
  CONFIRME: 'success',
  REFUSE: 'neutral',
  ANNULE: 'neutral',
  TERMINE: 'info',
};

@Component({
  selector: 'app-client-rendezvous',
  standalone: true,
  imports: [SkeletonComponent, CommonModule, ReactiveFormsModule, AlertComponent, StatusBadgeComponent, ModalComponent, VehicleAvatarComponent],
  templateUrl: './client-rendezvous.component.html',
})
export class ClientRendezVousComponent implements OnInit {
  private cdr = inject(ChangeDetectorRef);
  private service = inject(ClientRendezVousService);
  private portalService = inject(ClientPortalService);
  private vehiculeService = inject(ClientVehiculeService);
  private fb = inject(FormBuilder);

  rendezvous: RendezVous[] = [];
  filtered: RendezVous[] = [];
  selected: RendezVous | null = null;
  vehicules: ClientBookingContextVehicule[] = [];
  garages: ClientBookingContextGarage[] = [];
  reservationStatus: ClientReservationBookingStatus | null = null;
  loadingBookingContext = false;
  bookingContextError = '';
  loading = false;
  showCreateModal = false;
  showCancelModal = false;
  cancelTargetId: number | null = null;
  cancelReason = '';
  cancelErrorMessage = '';
  cancelSaving = false;
  saving = false;
  successMessage = '';
  errorMessage = '';
  modalErrorMessage = '';

  vehiculeSearchTerm = '';
  vehiculeDropdownOpen = false;
  showVehiculeCreateForm = false;
  vehiculeSaving = false;
  vehiculeCreateError = '';
  vehiculeTransferMessage = '';
  duplicateVehicleData: { immatriculation: string; numeroChassis?: string | null } | null = null;
  requestingVehicleTransfer = false;

  searchTerm = '';
  statutFilter = '';
  sortOrder: SortOrder = 'recent';

  form: FormGroup = this.fb.group({
    dateRendezVous: ['', Validators.required],
    motif: ['', Validators.required],
    vehiculeId: [null, Validators.required],
    garageId: [null, Validators.required]
  });

  vehiculeForm: FormGroup = this.fb.group({
    immatriculation: ['', Validators.required],
    marque: ['', Validators.required],
    modele: ['', Validators.required],
    annee: [null],
    kilometrage: [null],
    numeroChassis: [''],
  });

  readonly statutLabels = STATUT_LABELS;
  readonly statutTones = STATUT_TONES;
  readonly statutOptions = Object.keys(STATUT_LABELS) as RendezVousStatus[];

  ngOnInit(): void {
    this.load();
  }

  loadBookingContext(): void {
    this.loadingBookingContext = true;
    this.bookingContextError = '';
    this.portalService.getBookingContext().subscribe({
      next: ctx => {
        this.vehicules = ctx.vehicules ?? [];
        this.garages = ctx.garages ?? [];
        this.reservationStatus = ctx.reservation ?? null;
        this.loadingBookingContext = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loadingBookingContext = false;
        this.bookingContextError = 'Impossible de vérifier les conditions de prise de rendez-vous. Réessayez.';
        this.cdr.markForCheck();
      }
    });
  }

  get minDateTime(): string {
    const now = new Date();
    const pad = (n: number) => n.toString().padStart(2, '0');
    const year = now.getFullYear();
    const month = pad(now.getMonth() + 1);
    const day = pad(now.getDate());
    const hours = pad(now.getHours());
    const minutes = pad(now.getMinutes());
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  }

  get vehiculesDisponibles(): ClientBookingContextVehicule[] {
    return this.vehicules.filter(v => v.disponiblePourRdv);
  }

  get vehiculesFiltres(): ClientBookingContextVehicule[] {
    const term = this.vehiculeSearchTerm.trim().toLowerCase();
    return this.vehiculesDisponibles.filter(v => !term
      || v.immatriculation.toLowerCase().includes(term)
      || v.marque.toLowerCase().includes(term)
      || v.modele.toLowerCase().includes(term));
  }

  selectedVehiculeLabel(): string {
    const id = this.form.get('vehiculeId')?.value;
    const v = this.vehicules.find(x => x.id === id);
    return v ? `${v.immatriculation} — ${v.marque} ${v.modele}` : '';
  }

  onVehiculeSearch(value: string): void {
    this.vehiculeSearchTerm = value;
    this.vehiculeDropdownOpen = true;
  }

  openVehiculeDropdown(): void {
    this.vehiculeSearchTerm = '';
    this.vehiculeDropdownOpen = true;
  }

  selectVehicule(id: number | null): void {
    this.form.get('vehiculeId')?.setValue(id);
    this.vehiculeSearchTerm = '';
    this.vehiculeDropdownOpen = false;
  }

  closeVehiculeDropdownDelayed(): void {
    setTimeout(() => this.vehiculeDropdownOpen = false, 150);
  }

  openVehiculeCreateForm(): void {
    this.vehiculeForm.reset();
    this.vehiculeCreateError = '';
    this.vehiculeTransferMessage = '';
    this.duplicateVehicleData = null;
    this.showVehiculeCreateForm = true;
    this.vehiculeDropdownOpen = false;
  }

  closeVehiculeCreateForm(): void {
    this.showVehiculeCreateForm = false;
    this.vehiculeCreateError = '';
    this.vehiculeTransferMessage = '';
    this.duplicateVehicleData = null;
  }

  clearDuplicateVehicleRequest(): void {
    this.duplicateVehicleData = null;
    this.vehiculeCreateError = '';
  }

  saveVehicule(): void {
    if (this.vehiculeForm.invalid) {
      this.vehiculeForm.markAllAsTouched();
      return;
    }

    this.vehiculeSaving = true;
    this.vehiculeCreateError = '';

    this.vehiculeService.create(this.vehiculeForm.value).subscribe({
      next: (vehicule) => {
        this.vehiculeSaving = false;
        const newV: ClientBookingContextVehicule = {
          id: vehicule.id,
          immatriculation: vehicule.immatriculation,
          marque: vehicule.marque,
          modele: vehicule.modele,
          annee: vehicule.annee,
          kilometrage: vehicule.kilometrage,
          numeroChassis: vehicule.numeroChassis,
          disponiblePourRdv: true,
          actif: false
        };
        this.vehicules = [...this.vehicules, newV];
        this.selectVehicule(vehicule.id);
        this.showVehiculeCreateForm = false;
        this.cdr.markForCheck();
      },
      error: (err: any) => {
        this.vehiculeSaving = false;
        const message = typeof err.error === 'string'
          ? err.error
          : err.error?.message || err.message || "Impossible d'ajouter ce véhicule.";
        const isDuplicateVehicle = err.status === 409
          && /immatriculation|chassis|véhicule|vehicle/i.test(message)
          || /immatriculation.{0,100}(exist|déjà)|(?:numéro|numero) de châssis.{0,100}(exist|déjà)|déjà exist/i.test(message);
        if (isDuplicateVehicle) {
          this.duplicateVehicleData = {
            immatriculation: String(this.vehiculeForm.value.immatriculation || '').trim().toUpperCase(),
            numeroChassis: this.vehiculeForm.value.numeroChassis || null,
          };
          this.vehiculeCreateError = 'Ce véhicule est déjà enregistré. Envoyez une demande de transfert aux agents.';
        } else {
          this.vehiculeCreateError = message;
        }
        this.cdr.markForCheck();
      },
    });
  }

  requestVehicleTransfer(): void {
    if (!this.duplicateVehicleData || this.requestingVehicleTransfer) return;
    this.requestingVehicleTransfer = true;
    this.vehiculeService.requestTransfer({
      ...this.duplicateVehicleData,
      requestNote: 'Demande envoyée depuis le formulaire de prise de rendez-vous.',
    }).subscribe({
      next: () => {
        this.requestingVehicleTransfer = false;
        this.vehiculeCreateError = '';
        this.vehiculeTransferMessage = 'Votre demande a été envoyée à OAS pour vérification. Vous pourrez sélectionner ce véhicule pour votre rendez-vous après validation.';
        this.duplicateVehicleData = null;
        this.vehiculeForm.reset();
        this.showVehiculeCreateForm = false;
        this.cdr.markForCheck();
      },
      error: (err: any) => {
        this.requestingVehicleTransfer = false;
        this.vehiculeCreateError = err.error?.message || 'Impossible d’envoyer la demande de transfert.';
        this.cdr.markForCheck();
      },
    });
  }

  load(): void {
    this.loading = true;
    this.service.getAll().subscribe({
      next: rdv => {
        this.rendezvous = extractContent(rdv);
        this.loading = false;
        this.cdr.markForCheck();
        this.applyFilter();
        this.cdr.markForCheck();
      },
      error: () => {
        this.loading = false;
        this.cdr.markForCheck();
        this.errorMessage = 'Impossible de charger vos rendez-vous.';
      },
    });
  }

  applyFilter(): void {
    const term = this.searchTerm.trim().toLowerCase();
    this.filtered = this.rendezvous
      .filter(r => !this.statutFilter || r.statut === this.statutFilter)
      .filter(r => !term || r.motif?.toLowerCase().includes(term) || (r.vehiculeImmatriculation ?? '').toLowerCase().includes(term))
      .sort((a, b) => {
        const diff = new Date(a.dateRendezVous).getTime() - new Date(b.dateRendezVous).getTime();
        return this.sortOrder === 'recent' ? -diff : diff;
      });
  }

  onSearch(value: string): void {
    this.searchTerm = value;
    this.applyFilter(); this.cdr.markForCheck();
  }

  onStatutFilter(value: string): void {
    this.statutFilter = value;
    this.applyFilter(); this.cdr.markForCheck();
  }

  onSortChange(value: SortOrder): void {
    this.sortOrder = value;
    this.applyFilter(); this.cdr.markForCheck();
  }

  select(rdv: RendezVous): void {
    this.selected = rdv;
  }

  closeDetail(): void {
    this.selected = null;
  }

  openCreate(): void {
    this.form.reset();
    this.vehiculeSearchTerm = '';
    this.vehiculeDropdownOpen = false;
    this.showVehiculeCreateForm = false;
    this.vehiculeCreateError = '';
    this.vehiculeTransferMessage = '';
    this.duplicateVehicleData = null;
    this.modalErrorMessage = '';
    this.reservationStatus = null;
    this.bookingContextError = '';
    this.showCreateModal = true;
    this.loadBookingContext();
  }

  closeCreate(): void {
    this.showCreateModal = false;
    this.vehiculeTransferMessage = '';
    this.duplicateVehicleData = null;
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.modalErrorMessage = "Veuillez remplir tous les champs obligatoires.";
      return;
    }

    if (this.loadingBookingContext || !this.reservationStatus) {
      this.modalErrorMessage = this.bookingContextError || 'Vérification des conditions de prise de rendez-vous en cours.';
      return;
    }
    if (this.reservationStatus.demandeEnAttente) {
      this.modalErrorMessage = this.reservationStatus.motifBlocage
        || 'Une demande de rendez-vous est déjà en attente de décision.';
      return;
    }
    if (!this.reservationStatus.workflowAutorise && !this.reservationStatus.demandeDerogationPossible) {
      this.modalErrorMessage = this.reservationStatus.motifBlocage
        || 'La réservation n’est pas disponible pour le moment.';
      return;
    }

    this.saving = true;
    this.modalErrorMessage = '';

    this.service.create(this.form.value).subscribe({
      next: result => {
        this.saving = false;
        this.showCreateModal = false;
        if (result.type === 'DEROGATION_EN_ATTENTE') {
          this.reservationStatus = {
            workflowAutorise: false,
            plafondAtteint: this.reservationStatus?.plafondAtteint ?? false,
            factureEchueImpayee: this.reservationStatus?.factureEchueImpayee ?? false,
            demandeDerogationPossible: false,
            demandeEnAttente: true,
            motifBlocage: result.message,
            dateDemandeEnAttente: new Date().toISOString(),
          };
          this.successMessage = result.message;
        } else {
          this.successMessage = 'Votre demande de rendez-vous a bien été envoyée.';
          this.load();
        }
        setTimeout(() => this.successMessage = '', 4000);
        this.cdr.markForCheck();
      },
      error: (err: any) => {
        this.saving = false;
        const msg = typeof err.error === 'string' ? err.error : err.error?.message;
        this.modalErrorMessage = msg || "Une erreur est survenue lors de l'envoi de la demande.";
      },
    });
  }

  canCancel(statut: RendezVousStatus): boolean {
    return statut === 'EN_ATTENTE';
  }

  annuler(id: number): void {
    this.cancelTargetId = id;
    this.cancelReason = '';
    this.cancelErrorMessage = '';
    this.showCancelModal = true;
  }

  confirmerAnnulation(): void {
    const id = this.cancelTargetId;
    const reason = this.cancelReason.trim();
    if (!id || !reason) {
      this.cancelErrorMessage = 'Veuillez indiquer le motif de l’annulation.';
      return;
    }
    this.cancelSaving = true;
    this.service.annuler(id, reason).subscribe({
      next: () => {
        this.cancelSaving = false;
        this.showCancelModal = false;
        this.cancelTargetId = null;
        this.successMessage = 'Rendez-vous annulé.';
        setTimeout(() => this.successMessage = '', 4000);
        this.load();
      },
      error: (err: any) => {
        this.cancelSaving = false;
        this.cancelErrorMessage = err.error?.message || "Impossible d'annuler ce rendez-vous.";
      },
    });
  }
}
