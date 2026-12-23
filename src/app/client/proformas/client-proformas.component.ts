import { SkeletonComponent } from '../../shared/components/skeleton/skeleton.component';
import { ConfirmationService } from '../../shared/components/confirmation/confirmation.service';
import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ClientProformaService } from './client-proforma.service';
import { Proforma } from '../../shared/models';
import { AlertComponent } from '../../shared/components/alert/alert.component';
import { StatusBadgeComponent, BadgeTone } from '../ui/status-badge/status-badge.component';
import { VehicleAvatarComponent } from '../ui/vehicle-avatar/vehicle-avatar.component';
import { PdfLayoutDialogService } from '../../shared/components/pdf-layout-dialog/pdf-layout-dialog.service';
import { PdfViewerService } from '../../shared/components/pdf-viewer/pdf-viewer.service';

type SortOrder = 'recent' | 'ancien';

const STATUT_LABELS: Record<string, string> = {
  EN_ATTENTE: 'En attente',
  ACCEPTE: 'Accepté',
  REJETE: 'Refusé',
  CONVERTIE: 'Converti en facture',
};

const STATUT_TONES: Record<string, BadgeTone> = {
  EN_ATTENTE: 'pending',
  ACCEPTE: 'success',
  REJETE: 'danger',
  CONVERTIE: 'success',
};

@Component({
  selector: 'app-client-proformas',
  standalone: true,
  imports: [SkeletonComponent, CommonModule, AlertComponent, StatusBadgeComponent, VehicleAvatarComponent],
  templateUrl: './client-proformas.component.html',
})
export class ClientProformasComponent implements OnInit {
  private confirmation = inject(ConfirmationService);

  private cdr = inject(ChangeDetectorRef);
  private service = inject(ClientProformaService);
  private pdfLayoutDialog = inject(PdfLayoutDialogService);
  private pdfViewer = inject(PdfViewerService);

  proformas: Proforma[] = [];
  filtered: Proforma[] = [];
  selected: Proforma | null = null;
  loading = false;
  acting = false;
  successMessage = '';
  errorMessage = '';

  searchTerm = '';
  statutFilter = '';
  sortOrder: SortOrder = 'recent';

  readonly statutOptions = Object.keys(STATUT_LABELS);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.service.getAll().subscribe({
      next: proformas => { this.proformas = proformas; this.loading = false; this.cdr.markForCheck(); this.applyFilter(); this.cdr.markForCheck(); },
      error: () => { this.loading = false; this.cdr.markForCheck(); this.errorMessage = 'Impossible de charger vos proformas.'; },
    });
  }

  applyFilter(): void {
    const term = this.searchTerm.trim().toLowerCase();
    this.filtered = this.proformas
      .filter(p => !this.statutFilter || (p.statut ?? 'EN_ATTENTE') === this.statutFilter)
      .filter(p => !term || p.numero?.toLowerCase().includes(term) || (p.immatriculation ?? '').toLowerCase().includes(term))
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

  select(proforma: Proforma): void {
    this.selected = proforma;
    this.service.getById(proforma.id).subscribe({
      next: details => { if (this.selected?.id === proforma.id) this.selected = details; this.cdr.markForCheck(); },
      error: () => { this.errorMessage = 'Impossible de charger le détail de cette proforma.'; this.cdr.markForCheck(); },
    });
  }

  async downloadPdf(proforma: Proforma): Promise<void> {
    const layoutKey = await this.pdfLayoutDialog.chooseLayout();
    if (!layoutKey) return;
    this.service.downloadPdf(proforma.id, layoutKey).subscribe({
      next: blob => void this.pdfViewer.openBlob(blob, {
        title: `Proforma ${proforma.numero || '#' + proforma.id}`,
        fileName: `Proforma-${proforma.numero || proforma.id}-${layoutKey === 'AVEC_ENTETE' ? 'avec-entete' : 'sans-entete'}.pdf`,
      }),
      error: (err: any) => { this.errorMessage = err.error?.message || 'Impossible de télécharger cette proforma.'; this.cdr.markForCheck(); },
    });
  }

  closeDetail(): void {
    this.selected = null;
  }

  isPending(proforma: Proforma): boolean {
    const status = (proforma.statut || 'EN_ATTENTE').trim().toUpperCase();
    return !['ACCEPTE', 'REJETE', 'ANNULEE', 'PAYEE', 'PARTIELLEMENT_PAYEE', 'CONVERTIE'].includes(status);
  }

  statutLabel(proforma: Proforma): string {
    return STATUT_LABELS[proforma.statut ?? 'EN_ATTENTE'] ?? proforma.statut ?? 'En attente';
  }

  statutTone(proforma: Proforma): BadgeTone {
    return STATUT_TONES[proforma.statut ?? 'EN_ATTENTE'] ?? 'neutral';
  }

  valider(id: number): void {
    this.acting = true;
    this.service.valider(id).subscribe({
      next: () => {
        this.acting = false;
        if (this.selected && this.selected.id === id) this.selected.statut = 'ACCEPTE';
        this.successMessage = 'Proforma validée.';
        setTimeout(() => this.successMessage = '', 4000);
        this.load();
      },
      error: (err: any) => {
        this.acting = false;
        this.errorMessage = err.error?.message || 'Impossible de valider cette proforma.';
      },
    });
  }

  async refuser(id: number): Promise<void> {
    if (!await this.confirmation.confirm('Confirmer le refus de cette proforma ?')) return;
    this.acting = true;
    this.service.refuser(id).subscribe({
      next: () => {
        this.acting = false;
        if (this.selected && this.selected.id === id) this.selected.statut = 'REJETE';
        this.successMessage = 'Proforma refusée.';
        setTimeout(() => this.successMessage = '', 4000);
        this.load();
      },
      error: (err: any) => {
        this.acting = false;
        this.errorMessage = err.error?.message || 'Impossible de refuser cette proforma.';
      },
    });
  }

  remiseGenerale(proforma: Proforma): number {
    const remisePieces = (proforma.lignesPieces ?? []).reduce((s, ligne) => {
      const brut = (Number(ligne.quantite) || 0) * (Number(ligne.prix) || 0);
      const net = Number(ligne.montantTotal ?? Math.round(brut * (1 - (Number(ligne.tauxRemise) || 0) / 100)));
      return s + brut - net;
    }, 0);
    const remiseMo = (proforma.lignesMainDoeuvres ?? []).reduce((s, ligne) => {
      const brut = (Number(ligne.nbreHeure) || 0) * (Number(ligne.tarifHoraire) || 0);
      const net = Number(ligne.montantTotal ?? Math.round(brut * (1 - (Number(ligne.tauxRemise) || 0) / 100)));
      return s + brut - net;
    }, 0);
    return remisePieces + remiseMo;
  }
}
