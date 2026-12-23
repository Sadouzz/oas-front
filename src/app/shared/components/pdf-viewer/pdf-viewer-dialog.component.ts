import { SkeletonComponent } from '../skeleton/skeleton.component';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DIALOG_DATA, DialogModule, DialogRef } from '@angular/cdk/dialog';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Observable } from 'rxjs';

export interface PdfViewerDialogData {
  title?: string;
  fileName: string;
  blob?: Blob;
  source$?: Observable<Blob>;
}

@Component({
  selector: 'app-pdf-viewer-dialog',
  standalone: true,
  imports: [SkeletonComponent, DialogModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      class="flex h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-oas-line bg-white text-oas-ink shadow-2xl"
      aria-labelledby="pdf-viewer-title"
    >
      <header class="flex flex-wrap items-center justify-between gap-3 border-b border-oas-line bg-slate-50 px-4 py-3 sm:px-5">
        <div class="flex min-w-0 items-center gap-3">
          <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-oas-accent-bg text-oas-accent">
            <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round"
                d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
              <path stroke-linecap="round" stroke-linejoin="round" d="M13 3v6h6" />
            </svg>
          </div>
          <div class="min-w-0">
            <h2 id="pdf-viewer-title" class="truncate text-sm font-extrabold text-oas-ink sm:text-base">
              {{ data.title || 'Aperçu du document PDF' }}
            </h2>
            <p class="truncate text-xs text-oas-muted">{{ data.fileName }}</p>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            (click)="print()"
            [disabled]="!objectUrl || loading"
            class="inline-flex items-center gap-1.5 rounded-lg border border-oas-line bg-white px-3 py-1.5 text-xs font-bold text-oas-ink transition hover:bg-oas-bg disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            title="Imprimer le document"
          >
            <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round"
                d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
            </svg>
            <span class="hidden sm:inline">Imprimer</span>
          </button>

          <button
            type="button"
            (click)="openInNewTab()"
            [disabled]="!objectUrl || loading"
            class="inline-flex items-center gap-1.5 rounded-lg border border-oas-line bg-white px-3 py-1.5 text-xs font-bold text-oas-ink transition hover:bg-oas-bg disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            title="Ouvrir dans un nouvel onglet"
          >
            <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round"
                d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
            <span class="hidden md:inline">Nouvel onglet</span>
          </button>

          <button
            type="button"
            (click)="download()"
            [disabled]="!objectUrl || loading"
            class="inline-flex items-center gap-1.5 rounded-lg bg-oas-accent px-3 py-1.5 text-xs font-bold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            title="Télécharger le PDF"
          >
            <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round"
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            <span>Télécharger</span>
          </button>

          <button
            type="button"
            (click)="close()"
            class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-oas-line bg-white text-oas-muted transition hover:bg-oas-bg hover:text-oas-ink cursor-pointer"
            aria-label="Fermer le visualiseur"
            title="Fermer"
          >
            <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </header>

      <div class="relative flex-1 min-h-0 bg-slate-200/70">
        @if (loading) {
          <app-skeleton variant="document" [rows]="5" label="Chargement du PDF..." />
        } @else if (error) {
          <div class="flex h-full flex-col items-center justify-center p-6 text-center">
            <div class="max-w-md rounded-xl border border-oas-bad/30 bg-white p-6 shadow-sm">
              <p class="text-sm font-bold text-oas-bad">{{ error }}</p>
              <button
                type="button"
                (click)="close()"
                class="mt-4 rounded-lg border border-oas-line px-4 py-2 text-xs font-bold text-oas-ink hover:bg-oas-bg cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        } @else if (isImage && objectUrl) {
          <img [src]="objectUrl" [alt]="data.title || data.fileName"
            class="mx-auto h-full w-full object-contain" />
        } @else if (safeUrl) {
          <iframe
            #pdfFrame
            [src]="safeUrl"
            [title]="data.title || data.fileName"
            class="h-full w-full border-0 bg-white"
          ></iframe>
        }
      </div>
    </section>
  `,
})
export class PdfViewerDialogComponent implements OnInit, OnDestroy {
  private readonly dialogRef = inject(DialogRef<void, PdfViewerDialogComponent>);
  readonly data = inject<PdfViewerDialogData>(DIALOG_DATA);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  @ViewChild('pdfFrame') pdfFrame?: ElementRef<HTMLIFrameElement>;

  loading = false;
  error = '';
  objectUrl: string | null = null;
  safeUrl: SafeResourceUrl | null = null;
  isImage = false;

  ngOnInit(): void {
    if (this.data.blob) {
      void this.loadBlob(this.data.blob);
      return;
    }

    if (this.data.source$) {
      this.loading = true;
      this.data.source$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (blob) => {
          this.loading = false;
          void this.loadBlob(blob);
        },
        error: (err: any) => {
          this.loading = false;
          this.error = err?.error?.message || 'Impossible de charger le document PDF.';
          this.cdr.markForCheck();
        },
      });
      return;
    }

    this.error = 'Aucun document PDF fourni.';
  }

  private async loadBlob(blob: Blob): Promise<void> {
    if (!blob || blob.size < 5) {
      this.error = 'Le document PDF reçu est vide ou invalide.';
      this.cdr.markForCheck();
      return;
    }

    if (blob.type && blob.type.includes('json')) {
      try {
        const text = await blob.text();
        const parsed = JSON.parse(text);
        this.error = parsed?.message || 'Erreur lors de la génération du PDF.';
      } catch {
        this.error = 'Erreur lors de la génération du PDF.';
      }
      this.cdr.markForCheck();
      return;
    }

    const imageType = /^image\/(png|jpeg|webp|gif|avif|bmp)$/i.test(blob.type);
    const imageExtension = /\.(png|jpe?g|webp|gif|avif|bmp)$/i.exec(this.data.fileName)?.[1]?.toLowerCase();
    this.isImage = imageType || ((!blob.type || blob.type === 'application/octet-stream') && !!imageExtension);
    const fallbackImageType = imageExtension === 'jpg' ? 'jpeg' : imageExtension;
    const pdfBlob = imageType ? blob : this.isImage
      ? new Blob([blob], { type: `image/${fallbackImageType}` })
      : new Blob([blob], { type: 'application/pdf' });
    this.revokeUrl();
    this.objectUrl = URL.createObjectURL(pdfBlob);
    this.safeUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.objectUrl);
    this.error = '';
    this.cdr.markForCheck();
  }

  download(): void {
    if (!this.objectUrl) return;
    const anchor = document.createElement('a');
    anchor.href = this.objectUrl;
    anchor.download = this.data.fileName || 'document.pdf';
    anchor.click();
  }

  print(): void {
    if (!this.objectUrl) return;
    if (this.isImage) {
      const printWindow = window.open(this.objectUrl, '_blank');
      printWindow?.addEventListener('load', () => {
        printWindow.focus();
        printWindow.print();
      }, { once: true });
      return;
    }
    try {
      const win = this.pdfFrame?.nativeElement?.contentWindow;
      if (win) {
        win.focus();
        win.print();
        return;
      }
    } catch {
      // Fallback below if browser PDF frame restricts programmatic print
    }
    this.openInNewTab();
  }

  openInNewTab(): void {
    if (!this.objectUrl) return;
    window.open(this.objectUrl, '_blank', 'noopener');
  }

  close(): void {
    this.dialogRef.close();
  }

  private revokeUrl(): void {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    this.safeUrl = null;
  }

  ngOnDestroy(): void {
    this.revokeUrl();
  }
}
