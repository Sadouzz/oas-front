import { SkeletonComponent } from '../../shared/components/skeleton/skeleton.component';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmationService } from '../../shared/components/confirmation/confirmation.service';
import { Component, inject, OnInit, ChangeDetectorRef } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { CommonModule, DecimalPipe } from '@angular/common';
import { DevisPrevisionnelService } from './devis-previsionnel.service';
import { ClientService } from '../clients/client.service';
import { VehiculeService } from '../vehicules/vehicule.service';
import { AlertComponent } from '../../shared/components/alert/alert.component';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';
import { BasePaginatedComponent } from '../../shared/components/base-paginated.component';
import { DevisPrevisionnel, ClientModel, VehiculeModel, extractContent } from '../../shared/models';
import { LucidePlus } from '@lucide/angular';
import { DevisPrevisionnelPrintComponent } from '../../shared/document-print';
import { PdfLayoutDialogService } from '../../shared/components/pdf-layout-dialog/pdf-layout-dialog.service';
import { PdfViewerService } from '../../shared/components/pdf-viewer/pdf-viewer.service';

@Component({
  selector: 'app-devis-previsionnels',
  standalone: true,
  imports: [SkeletonComponent, CommonModule, ReactiveFormsModule, DecimalPipe, AlertComponent, PaginationComponent, LucidePlus, DevisPrevisionnelPrintComponent],
  templateUrl: './devis-previsionnels.component.html',
})
export class DevisPrevisionnelsComponent extends BasePaginatedComponent implements OnInit {
  canUse(action: string): boolean {
    return this.permissionAuth.hasPermission('ESTIMATE_' + action);
  }

  private readonly permissionAuth = inject(AuthService);
  private confirmation = inject(ConfirmationService);

  private cdr = inject(ChangeDetectorRef);
  private service = inject(DevisPrevisionnelService);
  private clientService = inject(ClientService);
  private vehiculeService = inject(VehiculeService);
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private pdfLayoutDialog = inject(PdfLayoutDialogService);
  private pdfViewer = inject(PdfViewerService);

  devis: DevisPrevisionnel[] = [];
  clients: ClientModel[] = [];
  vehicules: VehiculeModel[] = [];
  loading = true;
  saving = false;
  showModal = false;
  isNew = true;
  editingId: number | null = null;
  successMessage = '';
  errorMessage = '';
  selectedDevisForPrint: any = null;

  filterClientId = '';
  private searchTimeout: any;

  form: FormGroup = this.fb.group({
    clientId: [null, Validators.required],
    vehiculeId: [null, Validators.required],
    notesReparation: ['', Validators.required],
    montantTotal: [null, [Validators.required, Validators.min(0)]],
    kilometrageVehicule: [null, [Validators.required, Validators.min(0)]],
  });

  ngOnInit() {
    this.clientService.getAll().subscribe({ next: c => this.clients = extractContent(c), error: () => {} });
    this.vehiculeService.getAll().subscribe({ next: v => this.vehicules = extractContent(v), error: () => {} });

    this.route.queryParams.subscribe(params => {
      if (params['action'] === 'new') {
        this.openNew();
      }
      if (params['clientId']) {
        this.filterClientId = params['clientId'];
      }
      if (params['search'] || params['keyword']) {
        this.searchTerm = (params['search'] || params['keyword']).toLowerCase().trim();
      }
      this.loadData();
    });
  }

  loadData() {
    this.loading = true;
    this.cdr.markForCheck();
    const params = this.getPageParams({
      clientId: this.filterClientId ? Number(this.filterClientId) : undefined,
    });
    this.service.getAll(params).subscribe({
      next: data => {
        this.devis = this.applyPageResponse<DevisPrevisionnel>(data);
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.devis = [];
        this.totalElements = 0;
        this.serverTotalPages = 1;
        this.loading = false;
        this.cdr.markForCheck();
      },
    });
  }

  override onSearch(e: Event) {
    this.searchTerm = (e.target as HTMLInputElement).value.toLowerCase().trim();
    clearTimeout(this.searchTimeout);
    this.searchTimeout = setTimeout(() => {
      this.page = 1;
      this.loadData();
    }, 300);
  }

  onClientFilter(e: Event) {
    this.filterClientId = (e.target as HTMLSelectElement).value;
    this.page = 1;
    this.loadData();
  }

  openNew() {
    this.isNew = true;
    this.editingId = null;
    this.form.reset();
    this.showModal = true;
  }

  openEdit(d: DevisPrevisionnel) {
    this.isNew = false;
    this.editingId = d.id;
    this.form.patchValue({
      clientId: d.client?.id ?? null,
      vehiculeId: d.vehicule?.id ?? null,
      notesReparation: d.notesReparation,
      montantTotal: d.montantTotal,
      kilometrageVehicule: d.kilometrageVehicule,
    });
    this.showModal = true;
  }

  save() {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.saving = true;
    const raw = this.form.value;
    const payload = {
      clientId: Number(raw.clientId),
      vehiculeId: Number(raw.vehiculeId),
      notesReparation: raw.notesReparation,
      montantTotal: Number(raw.montantTotal),
      kilometrageVehicule: Number(raw.kilometrageVehicule),
    };
    const req$ = this.isNew
      ? this.service.create(payload)
      : this.service.update(this.editingId!, payload);
    req$.subscribe({
      next: () => { this.showModal = false; this.loadData(); this.notify('Devis enregistré.'); },
      error: () => { this.saving = false; this.notifyError('Erreur lors de la sauvegarde.'); },
    });
  }

  async delete(id: number) {
    if (!await this.confirmation.confirm('Supprimer ce devis ?')) return;
    this.service.delete(id).subscribe({
      next: () => { this.loadData(); this.notify('Devis supprimé.'); },
      error: () => this.notifyError('Erreur lors de la suppression.'),
    });
  }

  async valider(id: number) {
    if (!await this.confirmation.confirm('Voulez-vous vraiment forcer la validation de ce devis ?')) return;
    this.service.valider(id).subscribe({
      next: () => { this.loadData(); this.notify('Devis validé avec succès.'); },
      error: () => this.notifyError('Erreur lors de la validation du devis.'),
    });
  }

  imprimerDevis(d: DevisPrevisionnel) {
    const c = d.client as any;
    const v = d.vehicule as any;
    this.selectedDevisForPrint = {
      ...d,
      numero: d.numero || ('DK/' + d.id),
      date: (d as any).date || (d as any).dateCreation || (d as any).createdAt || new Date().toISOString(),
      agentNom: (d as any).agentNom
        || (d.agent ? `${d.agent.firstName || ''} ${d.agent.lastName || ''}`.trim() : '')
        || 'EL HAJ',
      client: {
        id: c?.id,
        nom: c ? `${c.firstName || ''} ${c.lastName || ''}`.trim() : '-',
        telephone: c?.phone || c?.telephone || '-',
        email: c?.email || '-',
        adresse: c?.address || c?.adresse || 'Dakar'
      },
      vehicule: {
        annee: v?.annee || '-',
        marque: v?.marque || '-',
        modele: v?.modele || '-',
        immatriculation: v?.immatriculation || '-',
        kilometrage: d.kilometrageVehicule || v?.kilometrage || '-',
        chassis: v?.numeroChassis || v?.chassis || '-'
      },
      montantEstime: d.montantTotal || 0,
      remarques: (d as any).remarques || 'Sous réserve de vises cachés',
      reparations: d.notesReparation || '-'
    };
    this.cdr.detectChanges();
    setTimeout(() => {
      window.print();
    }, 50);
  }

  async ouvrirPdf(id: number) {
    const layoutKey = await this.pdfLayoutDialog.chooseLayout();
    if (!layoutKey) return;
    this.service.downloadPdf(id, layoutKey).subscribe({
      next: blob => {
        void this.pdfViewer.openBlob(blob, {
          title: `Devis prévisionnel #${id}`,
          fileName: `devis-${id}-${layoutKey === 'AVEC_ENTETE' ? 'avec-entete' : 'sans-entete'}.pdf`,
        });
      },
      error: () => this.notifyError('Impossible de télécharger le devis en PDF.'),
    });
  }

  formatDate(d: string): string { return new Date(d).toLocaleDateString('fr-FR'); }
  formatMontant(n: number): string { return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'XOF' }).format(n); }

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
}
