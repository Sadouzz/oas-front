import { EnvironmentInjector, Injectable, createEnvironmentInjector, importProvidersFrom, inject } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import type { PdfViewerDialogData } from './pdf-viewer-dialog.component';

@Injectable({ providedIn: 'root' })
export class PdfViewerService {
  private readonly injector = inject(EnvironmentInjector);

  async openBlob(blob: Blob, options: { title?: string; fileName: string }): Promise<void> {
    await this.open({
      blob,
      title: options.title,
      fileName: options.fileName,
    });
  }

  async openFromObservable(source$: Observable<Blob>, options: { title?: string; fileName: string }): Promise<void> {
    await this.open({
      source$,
      title: options.title,
      fileName: options.fileName,
    });
  }

  async open(data: PdfViewerDialogData): Promise<void> {
    const [dialogModule, componentModule] = await Promise.all([
      import('@angular/cdk/dialog'),
      import('./pdf-viewer-dialog.component'),
    ]);
    const dialogInjector = createEnvironmentInjector(
      [importProvidersFrom(dialogModule.DialogModule)],
      this.injector,
    );
    const dialog = dialogInjector.get(dialogModule.Dialog);
    const ref = dialog.open<void, PdfViewerDialogData, import('./pdf-viewer-dialog.component').PdfViewerDialogComponent>(
      componentModule.PdfViewerDialogComponent,
      {
        data,
        width: 'min(96vw, 72rem)',
        maxWidth: '96vw',
        maxHeight: '92vh',
        autoFocus: 'first-tabbable',
        restoreFocus: true,
        ariaLabel: data.title || 'Visualiseur PDF',
        panelClass: 'oas-pdf-viewer-dialog',
      },
    );
    try {
      await firstValueFrom(ref.closed);
    } finally {
      dialogInjector.destroy();
    }
  }
}
