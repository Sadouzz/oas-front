import { SkeletonComponent } from '../../shared/components/skeleton/skeleton.component';
import { ConfirmationService } from '../../shared/components/confirmation/confirmation.service';
import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ClientDevisService } from './client-devis.service';
import { DevisPrevisionnel, StatutDevis } from '../models';
import { AlertComponent } from '../../shared/components/alert/alert.component';
import { StatusBadgeComponent, BadgeTone } from '../ui/status-badge/status-badge.component';
import { VehicleAvatarComponent } from '../ui/vehicle-avatar/vehicle-avatar.component';
import { PdfLayoutDialogService } from '../../shared/components/pdf-layout-dialog/pdf-layout-dialog.service';
import { PdfViewerService } from '../../shared/components/pdf-viewer/pdf-viewer.service';

type SortOrder = 'recent' | 'ancien';

const STATUT_LABELS: Record<StatutDevis, string> = {
  EN_ATTENTE: 'En attente',
  ACCEPTE: 'Accepté',
  REJETE: 'Refusé',
  PAYEE: 'Payé',
  PARTIELLEMENT_PAYEE: 'Partiellement payé',
  ANNULEE: 'Annulé',
};

const STATUT_TONES: Record<StatutDevis, BadgeTone> = {
  EN_ATTENTE: 'pending',
  ACCEPTE: 'success',
  REJETE: 'danger',
  PAYEE: 'success',
  PARTIELLEMENT_PAYEE: 'info',
  ANNULEE: 'neutral',
};

@Component({
  selector: 'app-client-devis',
  standalone: true,
  imports: [SkeletonComponent, CommonModule, AlertComponent, StatusBadgeComponent, VehicleAvatarComponent],
  templateUrl: './client-devis.component.html',
})
export class ClientDevisComponent implements OnInit {
  private confirmation = inject(ConfirmationService);

  private cdr = inject(ChangeDetectorRef);
  private service = inject(ClientDevisService);
  private pdfLayoutDialog = inject(PdfLayoutDialogService);
  private pdfViewer = inject(PdfViewerService);

  devis: DevisPrevisionnel[] = [];
  filtered: DevisPrevisionnel[] = [];
  selected: DevisPrevisionnel | null = null;
  loading = false;
  acting = false;
  successMessage = '';
  errorMessage = '';

  searchTerm = '';
  statutFilter = '';
  sortOrder: SortOrder = 'recent';

  readonly statutLabels = STATUT_LABELS;
  readonly statutTones = STATUT_TONES;
  readonly statutOptions = Object.keys(STATUT_LABELS) as StatutDevis[];

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.service.getAll().subscribe({
      next: devis => { this.devis = devis; this.loading = false; this.cdr.markForCheck(); this.applyFilter(); this.cdr.markForCheck(); },
      error: () => { this.loading = false; this.cdr.markForCheck(); this.errorMessage = 'Impossible de charger vos devis.'; },
    });
  }

  applyFilter(): void {
    const term = this.searchTerm.trim().toLowerCase();
    this.filtered = this.devis
      .filter(d => !this.statutFilter || d.statut === this.statutFilter)
      .filter(d => !term || (d.vehicule?.immatriculation ?? '').toLowerCase().includes(term))
      .sort((a, b) => {
        const diff = new Date(a.dateCreation).getTime() - new Date(b.dateCreation).getTime();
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

  select(devis: DevisPrevisionnel): void {
    this.selected = devis;
    this.service.getById(devis.id).subscribe({
      next: details => { if (this.selected?.id === devis.id) this.selected = details; this.cdr.markForCheck(); },
      error: () => { this.errorMessage = 'Impossible de charger le détail de ce devis.'; this.cdr.markForCheck(); },
    });
  }

  async downloadPdf(devis: DevisPrevisionnel): Promise<void> {
    const layoutKey = await this.pdfLayoutDialog.chooseLayout();
    if (!layoutKey) return;
    this.service.downloadPdf(devis.id, layoutKey).subscribe({
      next: blob => void this.pdfViewer.openBlob(blob, {
        title: `Devis ${devis.numero || '#' + devis.id}`,
        fileName: `Devis-${devis.numero || devis.id}-${layoutKey === 'AVEC_ENTETE' ? 'avec-entete' : 'sans-entete'}.pdf`,
      }),
      error: (err: any) => { this.errorMessage = err.error?.message || 'Impossible de télécharger ce devis.'; this.cdr.markForCheck(); },
    });
  }

  closeDetail(): void {
    this.selected = null;
  }

  isPending(devis: DevisPrevisionnel): boolean {
    return devis.statut === 'EN_ATTENTE';
  }

  accepter(id: number): void {
    this.acting = true;
    this.service.accepter(id).subscribe({
      next: updated => {
        this.acting = false;
        if (this.selected && this.selected.id === id) this.selected = updated;
        this.successMessage = 'Devis accepté.';
        setTimeout(() => this.successMessage = '', 4000);
        this.load();
      },
      error: (err: any) => {
        this.acting = false;
        this.errorMessage = err.error?.message || 'Impossible d’accepter ce devis.';
      },
    });
  }

  async refuser(id: number): Promise<void> {
    if (!await this.confirmation.confirm('Confirmer le refus de ce devis ?')) return;
    this.acting = true;
    this.service.refuser(id).subscribe({
      next: updated => {
        this.acting = false;
        if (this.selected && this.selected.id === id) this.selected = updated;
        this.successMessage = 'Devis refusé.';
        setTimeout(() => this.successMessage = '', 4000);
        this.load();
      },
      error: (err: any) => {
        this.acting = false;
        this.errorMessage = err.error?.message || 'Impossible de refuser ce devis.';
      },
    });
  }
}
