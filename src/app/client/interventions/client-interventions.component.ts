import { SkeletonComponent } from '../../shared/components/skeleton/skeleton.component';
import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ClientPortalService } from '../layout/client-portal.service';
import { ClientInterventionItem } from '../models';
import { AlertComponent } from '../../shared/components/alert/alert.component';
import { StatusBadgeComponent } from '../ui/status-badge/status-badge.component';
import { VehicleAvatarComponent } from '../ui/vehicle-avatar/vehicle-avatar.component';

type SortOrder = 'recent' | 'ancien';

@Component({
  selector: 'app-client-interventions',
  standalone: true,
  imports: [SkeletonComponent, CommonModule, AlertComponent, StatusBadgeComponent, VehicleAvatarComponent],
  templateUrl: './client-interventions.component.html',
})
export class ClientInterventionsComponent implements OnInit {
  private cdr = inject(ChangeDetectorRef);
  private portalService = inject(ClientPortalService);

  interventions: ClientInterventionItem[] = [];
  filtered: ClientInterventionItem[] = [];
  selected: ClientInterventionItem | null = null;
  loading = false;
  errorMessage = '';

  searchTerm = '';
  statutFilter = '';
  sortOrder: SortOrder = 'recent';

  formatLignesReception(lignes: { nom: string; etat: boolean | null }[] | null | undefined): string {
    if (!lignes || !lignes.length) return '—';
    return lignes.map(l => l.nom + (l.etat === true ? ' (OK)' : l.etat === false ? ' (Non)' : '')).join(', ');
  }

  get statutOptions(): string[] {
    return [...new Set(this.interventions.map(i => i.statut))];
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.portalService.getInterventions().subscribe({
      next: interventions => {
        this.interventions = interventions;
        this.loading = false;
        this.cdr.markForCheck();
        this.applyFilter();
        this.cdr.markForCheck();
      },
      error: () => {
        this.loading = false;
        this.cdr.markForCheck();
        this.errorMessage = 'Impossible de charger votre historique.';
      },
    });
  }

  applyFilter(): void {
    const term = this.searchTerm.trim().toLowerCase();
    this.filtered = this.interventions
      .filter(i => !this.statutFilter || i.statut === this.statutFilter)
      .filter(i => !term || i.numero.toLowerCase().includes(term) || (i.vehicule?.immatriculation ?? '').toLowerCase().includes(term))
      .sort((a, b) => {
        const diff = new Date(a.dateCreation).getTime() - new Date(b.dateCreation).getTime();
        return this.sortOrder === 'recent' ? -diff : diff;
      });
  }

  onSearch(value: string): void {
    this.searchTerm = value;
    this.applyFilter();
    this.cdr.markForCheck();
  }

  onStatutFilter(value: string): void {
    this.statutFilter = value;
    this.applyFilter();
    this.cdr.markForCheck();
  }

  onSortChange(value: SortOrder): void {
    this.sortOrder = value;
    this.applyFilter();
    this.cdr.markForCheck();
  }

  select(intervention: ClientInterventionItem): void {
    this.selected = intervention;
  }

  closeDetail(): void {
    this.selected = null;
  }

  statutLabel(statut: string): string {
    return statut ? statut.replaceAll('_', ' ').toLowerCase().replace(/^./, c => c.toUpperCase()) : '—';
  }
}
