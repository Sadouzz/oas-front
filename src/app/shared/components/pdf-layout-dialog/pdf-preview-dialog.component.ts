import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, DestroyRef, inject } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';

export interface PdfPreviewData {
  blob: Blob;
  filename: string;
}

@Component({
  standalone: true,
  template: `
    <section class="flex h-[85dvh] flex-col overflow-hidden rounded-xl bg-white shadow-xl">
      <header class="flex flex-wrap items-center justify-between gap-3 border-b border-oas-line p-4">
        <h2 class="font-bold text-oas-ink">Aperçu du PDF</h2>
        <div class="flex items-center gap-3">
          <a class="rounded-lg bg-oas-accent px-4 py-2 font-semibold text-white"
             [href]="url" [download]="data.filename">Télécharger</a>
          <button class="rounded-lg border border-oas-line px-4 py-2" type="button"
                  (click)="dialog.close()">Fermer</button>
        </div>
      </header>
      <iframe class="w-full flex-1 bg-oas-bg" title="Aperçu du document PDF" [src]="previewUrl"></iframe>
    </section>
  `,
})
export class PdfPreviewDialogComponent {
  readonly data = inject<PdfPreviewData>(DIALOG_DATA);
  readonly dialog = inject(DialogRef);
  readonly url = URL.createObjectURL(this.data.blob);
  readonly previewUrl = inject(DomSanitizer).bypassSecurityTrustResourceUrl(this.url);

  constructor() {
    inject(DestroyRef).onDestroy(() => URL.revokeObjectURL(this.url));
  }
}
