import { Component, inject, OnInit, ChangeDetectorRef } from '@angular/core';
import { RecuModel } from './models/recu.model';
import { RecuService } from './recu.service';
import { extractContent } from '../../shared/models';
import { NgClass } from '@angular/common';
import { LucideSearch, LucideReceipt, LucideDownload } from '@lucide/angular';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-gestion-recu',
  standalone: true,
  imports: [NgClass, LucideSearch, LucideReceipt, PaginationComponent],
  templateUrl: './gestion-recu.component.html'
})
export class GestionRecuComponent implements OnInit {
  private cdr = inject(ChangeDetectorRef);
  private recuService = inject(RecuService);

  recus: RecuModel[] = [];
  filtered: RecuModel[] = [];
  loading = true;

  page = 1;
  readonly pageSize = 10;
  searchTerm = '';

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading = true;
    this.recuService.getAll().subscribe({
      next: (data) => {
        this.recus = extractContent<RecuModel>(data);
        this.applyFilter();
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.recus = [];
        this.filtered = [];
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  applyFilter() {
    if (!this.searchTerm) {
      this.filtered = [...this.recus];
    } else {
      const term = this.searchTerm.toLowerCase();
      this.filtered = this.recus.filter(r => 
        (r.numero?.toLowerCase().includes(term)) ||
        (r.numeroFacture?.toLowerCase().includes(term)) ||
        (r.clientNom?.toLowerCase().includes(term)) ||
        (r.numeroOrdreReparation?.toLowerCase().includes(term))
      );
    }
    this.page = 1;
  }

  onSearch(e: Event) {
    this.searchTerm = (e.target as HTMLInputElement).value;
    this.applyFilter();
    this.cdr.markForCheck();
  }

  get paged(): RecuModel[] {
    return this.filtered.slice((this.page - 1) * this.pageSize, this.page * this.pageSize);
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.filtered.length / this.pageSize));
  }

  prevPage() { if (this.page > 1) this.page--; }
  nextPage() { if (this.page < this.totalPages) this.page++; }

  formatDate(d: string): string { return new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  fmt(n: number): string { return new Intl.NumberFormat('fr-FR').format(n ?? 0); }
  
  modePaiementLabel(mp: string | null | undefined): string {
    const m: Record<string, string> = {
      CHEQUE: 'Chèque', ESPECE: 'Espèces', VIREMENT: 'Virement',
      SOLDE_PREPAYE: 'Solde prépayé', WAVE: 'Wave', ORANGE_MONEY: 'Orange Money',
      CARTE_BANCAIRE: 'Carte bancaire', CARTE: 'Carte', AUTRE: 'Autre',
    };
    return m[mp ?? ''] ?? mp ?? '—';
  }
}
