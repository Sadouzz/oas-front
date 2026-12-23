import { SkeletonComponent } from '../../shared/components/skeleton/skeleton.component';
import { AuthService } from '../../core/services/auth.service';
import { Component, inject, OnInit, ChangeDetectorRef } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { StockService, InventaireResponse, LigneInventaire } from './inventaire.service';
import { AlertComponent } from '../../shared/components/alert/alert.component';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';
import { LucideSearch, LucideRefreshCw, LucideDownload, LucidePackage, LucideAlertTriangle, LucidePlus, LucideX } from '@lucide/angular';
import { extractContent } from '../../shared/models';

@Component({
  selector: 'app-inventaire',
  standalone: true,
  imports: [SkeletonComponent, ReactiveFormsModule, AlertComponent, PaginationComponent, LucideSearch, LucideAlertTriangle, LucideX],
  templateUrl: './inventaire.component.html',
})
export class InventaireComponent implements OnInit {
  private auth = inject(AuthService);
  get canCount(): boolean { return this.auth.hasPermission('INVENTORY_COUNT'); }
  private cdr = inject(ChangeDetectorRef);
  private fb = inject(FormBuilder);
  private stockService = inject(StockService);

  paged: LigneInventaire[] = [];
  totalElements = 0;
  totalPages = 0;
  private requestVersion = 0;
  page = 1;
  readonly pageSize = 10;
  loading = false;

  selectedPiece: LigneInventaire | null = null;
  showModal = false;
  submitting = false;
  result: InventaireResponse | null = null;
  errorMessage = '';
  successMessage = '';

  keyword = '';

  form = this.fb.group({
    stockMagasinPhysique: [null as number | null, [Validators.required, Validators.min(0)]],
    stockAtelierPhysique: [null as number | null, [Validators.required, Validators.min(0)]],
    motif: [''],
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    const version = ++this.requestVersion;
    this.loading = true;
    this.stockService.listerInventaire(this.keyword, this.page - 1, this.pageSize).subscribe({
      next: response => {
        if (version !== this.requestVersion) return;
        this.paged = extractContent(response);
        this.totalElements = response.totalElements;
        this.totalPages = response.totalPages;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: err => {
        if (version !== this.requestVersion) return;
        this.errorMessage = err.error?.message || 'Impossible de charger l’inventaire.';
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  onSearch(event: Event): void {
    this.keyword = (event.target as HTMLInputElement).value.trim();
    this.page = 1;
    this.load();
  }

  prevPage(): void { if (this.page > 1) { this.page--; this.load(); } }
  nextPage(): void { if (this.page < this.totalPages) { this.page++; this.load(); } }

  openModal(p: LigneInventaire) {
    this.selectedPiece = p;
    this.result = null;
    this.errorMessage = '';
    this.form.reset({
      stockMagasinPhysique: p.stockMagasin ?? 0,
      stockAtelierPhysique: p.stockAtelier ?? 0,
    });
    this.showModal = true;
  }

  closeModal() { this.showModal = false; this.selectedPiece = null; this.result = null; }

  submit() {
    if (this.form.invalid || !this.selectedPiece) { this.form.markAllAsTouched(); return; }
    const { stockMagasinPhysique, stockAtelierPhysique, motif } = this.form.value;
    this.submitting = true;
    this.errorMessage = '';
    this.stockService.inventaire(this.selectedPiece.id, stockMagasinPhysique!, stockAtelierPhysique!, motif ?? '').subscribe({
      next: (res) => {
        this.result = res;
        this.submitting = false;
        this.selectedPiece!.stockMagasin = res.stockMagasinPhysique;
        this.selectedPiece!.stockAtelier = res.stockAtelierPhysique;
        this.selectedPiece!.qteReelle = res.stockMagasinPhysique + res.stockAtelierPhysique;
        if (res.ajuste) {
          this.showSuccess(`Stock de "${this.selectedPiece!.reference}" corrigé.`);
        }
      },
      error: (err: any) => { this.errorMessage = err.error?.message || 'Erreur.'; this.submitting = false; }
    });
  }

  private showSuccess(msg: string) {
    this.successMessage = msg;
    setTimeout(() => this.successMessage = '', 4000);
  }

  get f() { return this.form.controls; }
}
