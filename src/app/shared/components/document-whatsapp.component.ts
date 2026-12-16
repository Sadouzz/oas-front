import { Component, computed, inject, input, signal } from '@angular/core';
import { DocumentShareService } from '../services/document-share.service';

@Component({
  selector: 'app-document-whatsapp',
  standalone: true,
  template: `
    @if (lien(); as href) {
      <a class="inline-flex rounded-lg border border-emerald-600 px-3 py-2 text-sm font-bold text-emerald-700"
         [href]="href" target="_blank" rel="noopener noreferrer">Ouvrir WhatsApp</a>
    } @else {
      <button class="rounded-lg border border-emerald-600 px-3 py-2 text-sm font-bold text-emerald-700"
              type="button" (click)="preparer()" [disabled]="chargement()">
        {{ chargement() ? 'Préparation…' : 'Envoyer par WhatsApp' }}
      </button>
    }
    @if (erreur()) { <p role="alert" class="text-sm text-oas-bad">{{ erreur() }}</p> }
  `,
})
export class DocumentWhatsappComponent {
  readonly type = input.required<'factures' | 'notes'>();
  readonly documentId = input.required<number>();
  readonly chargement = signal(false);
  private readonly partagePrepare = signal<{ id: number; url: string } | null>(null);
  readonly lien = computed(() => {
    const partage = this.partagePrepare();
    return partage?.id === this.documentId() ? partage.url : '';
  });
  readonly erreur = signal('');
  private readonly partage = inject(DocumentShareService);

  async preparer(): Promise<void> {
    if (this.chargement()) return;
    this.chargement.set(true);
    this.erreur.set('');
    try {
      const id = this.documentId();
      this.partagePrepare.set({ id, url: await this.partage.whatsapp(this.type(), id) });
    } catch (erreur) {
      this.erreur.set((erreur as { error?: { message?: string } }).error?.message
        || 'Impossible de préparer le message WhatsApp.');
    } finally {
      this.chargement.set(false);
    }
  }
}
