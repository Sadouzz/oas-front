import { ChangeDetectorRef, Component, EventEmitter, HostListener, Input, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { finalize } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';

export type ExcelImportType = 'clients' | 'vehicules' | 'pieces';

export interface ExcelImportResult {
  type: string;
  totalLignes: number;
  crees: number;
  rejetees: number;
  erreurs: { ligne: number; message: string }[];
}

/**
 * Bouton « Importer (Excel) » + fenêtre d'import : téléchargement du modèle,
 * envoi du fichier rempli et rapport ligne par ligne.
 */
@Component({
  selector: 'app-excel-import',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './excel-import.component.html',
})
export class ExcelImportComponent {
  private http = inject(HttpClient);
  private cdr = inject(ChangeDetectorRef);
  private api = `${environment.apiUrl}/api/imports`;

  @Input({ required: true }) type!: ExcelImportType;
  /** Libellé au pluriel affiché dans la fenêtre, ex. « clients ». */
  @Input() libelle = '';
  /** Émis après un import ayant créé au moins une ligne, pour recharger la liste. */
  @Output() imported = new EventEmitter<ExcelImportResult>();

  readonly maxBytes = 10 * 1024 * 1024;

  open = false;
  fichier: File | null = null;
  importing = false;
  downloading = false;
  error = '';
  result: ExcelImportResult | null = null;

  get titre(): string {
    return this.libelle || this.type;
  }

  ouvrir(): void {
    this.fichier = null;
    this.error = '';
    this.result = null;
    this.open = true;
  }

  fermer(): void {
    if (this.importing) return;
    this.open = false;
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.open) this.fermer();
  }

  telechargerModele(): void {
    if (this.downloading) return;
    this.downloading = true;
    this.error = '';
    this.http.get(`${this.api}/${this.type}/modele`, { responseType: 'blob' }).pipe(
      finalize(() => { this.downloading = false; this.cdr.markForCheck(); })
    ).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `modele-import-${this.type}.xlsx`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      error: () => { this.error = 'Impossible de télécharger le modèle.'; },
    });
  }

  onFichier(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) return;
    this.result = null;
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      this.error = 'Le fichier doit être au format Excel .xlsx (utilisez le modèle).';
      return;
    }
    if (file.size > this.maxBytes) {
      this.error = 'Le fichier dépasse la taille maximale autorisée (10 Mo).';
      return;
    }
    this.error = '';
    this.fichier = file;
  }

  importer(): void {
    if (!this.fichier || this.importing) return;
    const form = new FormData();
    form.append('fichier', this.fichier, this.fichier.name);
    this.importing = true;
    this.error = '';
    this.result = null;
    this.http.post<ExcelImportResult>(`${this.api}/${this.type}`, form).pipe(
      finalize(() => { this.importing = false; this.cdr.markForCheck(); })
    ).subscribe({
      next: res => {
        this.result = res;
        this.fichier = null;
        if (res.crees > 0) this.imported.emit(res);
      },
      error: err => {
        const body = err?.error;
        this.error = (typeof body === 'string' ? body : body?.message) || "L'import a échoué.";
      },
    });
  }

  formatTaille(bytes: number): string {
    if (bytes < 1024) return `${bytes} o`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
  }
}
