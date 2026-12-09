import { Injectable, NgZone, OnDestroy, inject } from '@angular/core';

/**
 * Tableaux « cartes » sur mobile.
 *
 * Tout <table class="oas-cards"> s'affiche, sous 768px, comme une pile de cartes
 * (voir styles.css). Pour que chaque valeur garde son libellé, ce service recopie
 * le texte de l'en-tête de colonne (<th>) dans l'attribut data-label de chaque
 * cellule (<td>). Un MutationObserver relance l'opération quand des lignes
 * changent (pagination, recherche, chargement), hors zone Angular.
 */
@Injectable({ providedIn: 'root' })
export class ResponsiveTablesService implements OnDestroy {
  private zone = inject(NgZone);
  private observer?: MutationObserver;
  private scheduled = false;

  start(): void {
    if (this.observer || typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    this.zone.runOutsideAngular(() => {
      this.observer = new MutationObserver(() => this.schedule());
      this.observer.observe(document.body, { childList: true, subtree: true });
      this.schedule();
    });
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }

  private schedule(): void {
    if (this.scheduled) return;
    this.scheduled = true;
    requestAnimationFrame(() => {
      this.scheduled = false;
      this.labelTables();
    });
  }

  private labelTables(): void {
    const tables = document.querySelectorAll<HTMLTableElement>('table.oas-cards');
    tables.forEach(table => {
      const headerRow = table.tHead?.rows[table.tHead.rows.length - 1];
      if (!headerRow) return;

      // Libellé par index de colonne (en tenant compte des colspan de l'en-tête).
      const labels: string[] = [];
      Array.from(headerRow.cells).forEach(th => {
        const text = (th.textContent || '').replace(/\s+/g, ' ').trim();
        for (let i = 0; i < (th.colSpan || 1); i++) labels.push(text);
      });

      Array.from(table.tBodies).forEach(tbody => {
        Array.from(tbody.rows).forEach(row => {
          let col = 0;
          Array.from(row.cells).forEach(cell => {
            const span = cell.colSpan || 1;
            const label = span === 1 ? (labels[col] || '') : '';
            if (cell.getAttribute('data-label') !== label) {
              if (label) cell.setAttribute('data-label', label);
              else cell.removeAttribute('data-label');
            }
            col += span;
          });
        });
      });
    });
  }
}
