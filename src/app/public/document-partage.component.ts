import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { DocumentShareService } from '../shared/services/document-share.service';

@Component({
  standalone: true,
  imports: [FormsModule],
  template: `
    <main class="mx-auto grid min-h-screen max-w-lg content-center px-5 py-10">
      <form class="space-y-5 rounded-xl border border-oas-line bg-white p-6 shadow-sm" (ngSubmit)="telecharger()">
        <h1 class="text-xl font-bold text-oas-ink">Télécharger votre document OAS</h1>
        <label class="block">
          <span class="font-semibold">Numéro de téléphone</span>
          <input class="mt-1 block w-full rounded-lg border p-2" type="tel" autocomplete="tel"
                 name="telephone" [(ngModel)]="telephone" maxlength="40" required>
        </label>
        <label class="block">
          <span class="font-semibold">Code reçu sur WhatsApp</span>
          <input class="mt-1 block w-full rounded-lg border p-2" inputmode="numeric" autocomplete="one-time-code"
                 name="code" [(ngModel)]="code" pattern="[0-9]{6}" maxlength="6" required>
        </label>
        <button class="rounded-lg bg-oas-accent px-4 py-2 font-bold text-white disabled:opacity-50"
                [disabled]="chargement() || telecharge()" type="submit">
          {{ chargement() ? 'Vérification…' : 'Télécharger le PDF' }}
        </button>
        @if (message()) { <p role="status">{{ message() }}</p> }
      </form>
    </main>
  `,
})
export class DocumentPartageComponent {
  private readonly partage = inject(DocumentShareService);
  private readonly token = inject(ActivatedRoute).snapshot.fragment ?? '';
  readonly chargement = signal(false);
  readonly telecharge = signal(false);
  readonly message = signal('');
  telephone = '';
  code = '';

  async telecharger(): Promise<void> {
    if (this.chargement() || this.telecharge()) return;
    this.chargement.set(true);
    this.message.set('');
    try {
      const pdf = await firstValueFrom(this.partage.verifier(this.token, this.telephone, this.code));
      const url = URL.createObjectURL(pdf);
      const lien = document.createElement('a');
      lien.href = url;
      lien.download = 'document-oas.pdf';
      lien.click();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      this.telecharge.set(true);
      this.message.set('Le téléchargement du PDF a démarré.');
    } catch (erreur) {
      this.message.set((erreur as { status?: number }).status === 403
        ? 'Lien expiré ou déjà utilisé, ou numéro et code incorrects. Vérifiez le message du garage.'
        : 'Le document est temporairement indisponible. Réessayez.');
    } finally {
      this.chargement.set(false);
    }
  }
}
