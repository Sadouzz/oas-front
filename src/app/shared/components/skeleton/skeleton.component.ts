import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type SkeletonVariant = 'table' | 'list' | 'cards' | 'stats' | 'detail' | 'document' | 'chat' | 'line';

/** Silhouette animée affichée à la place d'un contenu en cours de chargement. */
@Component({
  selector: 'app-skeleton',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'status',
    'aria-busy': 'true',
    '[class.sk-inline]': "variant() === 'line'",
    '[class.sk-dark]': 'dark()',
  },
  template: `
    <span class="sr-only">{{ label() }}</span>
    @switch (variant()) {
      @case ('table') {
        <div aria-hidden="true">
          @if (header()) {
            <div class="sk-row sk-head">
              @for (c of columnList(); track c) { <div><i class="sk" style="width:55%;height:10px"></i></div> }
            </div>
          }
          @for (r of rowList(); track r) {
            <div class="sk-row">
              @for (c of columnList(); track c) { <div><i class="sk" [style.width.%]="width(r, c)"></i></div> }
            </div>
          }
        </div>
      }
      @case ('list') {
        <div aria-hidden="true">
          @for (r of rowList(); track r) {
            <div class="sk-item">
              <i class="sk sk-avatar"></i>
              <div class="sk-stack"><i class="sk" [style.width.%]="width(r, 0)"></i><i class="sk" style="height:9px" [style.width.%]="width(r, 1) - 25"></i></div>
            </div>
          }
        </div>
      }
      @case ('cards') {
        <div class="sk-cards" aria-hidden="true">
          @for (r of rowList(); track r) {
            <div class="sk-card">
              @if (image()) { <i class="sk" style="width:100%;height:150px;border-radius:12px"></i> }
              <i class="sk" style="width:60%;height:16px"></i>
              <i class="sk" style="width:90%"></i>
              <i class="sk" style="width:45%"></i>
            </div>
          }
        </div>
      }
      @case ('stats') {
        <div class="sk-stats" aria-hidden="true">
          @for (r of rowList(); track r) {
            <div class="sk-card"><i class="sk" style="width:40%;height:26px"></i><i class="sk" style="width:75%"></i></div>
          }
        </div>
      }
      @case ('detail') {
        <div class="sk-detail" aria-hidden="true">
          <i class="sk" style="width:min(240px,60%);height:20px"></i>
          <div class="sk-fields">
            @for (r of rowList(); track r) {
              <div class="sk-stack"><i class="sk" style="width:35%;height:9px"></i><i class="sk" style="width:100%;height:36px;border-radius:10px"></i></div>
            }
          </div>
          <i class="sk" style="width:100%;height:90px;border-radius:12px"></i>
        </div>
      }
      @case ('document') {
        <div class="sk-page" aria-hidden="true">
          <div class="sk-page-head"><i class="sk" style="width:90px;height:44px"></i><i class="sk" style="width:35%;height:20px"></i></div>
          @for (r of rowList(); track r) { <i class="sk" [style.width.%]="width(r, 0) + 15"></i> }
          <i class="sk" style="width:100%;height:160px;border-radius:8px"></i>
        </div>
      }
      @case ('chat') {
        <div class="sk-chat" aria-hidden="true">
          @for (r of rowList(); track r) {
            <i class="sk" style="height:38px;border-radius:16px" [style.width.%]="width(r, 1) - 20" [style.align-self]="r % 2 ? 'flex-end' : 'flex-start'"></i>
          }
        </div>
      }
      @default { <i class="sk" aria-hidden="true" style="width:100%;height:10px"></i> }
    }
  `,
  styles: `
    :host { display: block; width: 100%; --sk-base: #e8edf3; --sk-light: #f6f8fb; --sk-line: #edf1f5; --sk-card: #fff; }
    :host(.sk-inline) { display: inline-block; width: 110px; vertical-align: middle; }
    :host(.sk-dark) { --sk-base: rgba(255,255,255,.08); --sk-light: rgba(255,255,255,.18); --sk-line: rgba(255,255,255,.1); --sk-card: transparent; }
    .sk {
      display: block; height: 12px; max-width: 100%; border-radius: 6px;
      background: linear-gradient(90deg, var(--sk-base) 25%, var(--sk-light) 50%, var(--sk-base) 75%);
      background-size: 200% 100%; animation: sk-shimmer 1.4s ease-in-out infinite;
    }
    .sk-row { display: flex; gap: 16px; padding: 16px; border-bottom: 1px solid var(--sk-line); }
    .sk-row > div { flex: 1; min-width: 0; }
    .sk-item { display: flex; align-items: center; gap: 12px; padding: 12px 16px; }
    .sk-avatar { width: 34px; height: 34px; border-radius: 50%; flex-shrink: 0; }
    .sk-stack { display: flex; flex: 1; flex-direction: column; gap: 8px; min-width: 0; }
    .sk-cards { display: grid; gap: 16px; grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr)); padding: 16px; }
    .sk-stats { display: grid; gap: 16px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .sk-card { display: flex; flex-direction: column; gap: 12px; padding: 16px; background: var(--sk-card); border: 1px solid var(--sk-line); border-radius: 16px; }
    .sk-detail { display: flex; flex-direction: column; gap: 20px; padding: 16px; }
    .sk-fields { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr)); }
    .sk-page { display: flex; flex-direction: column; gap: 16px; width: min(640px, 92%); margin: 24px auto; padding: 32px; background: #fff; border: 1px solid var(--sk-line); }
    .sk-page-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
    .sk-chat { display: flex; flex-direction: column; gap: 12px; padding: 16px; }
    @media (min-width: 1024px) { .sk-stats { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
    @media (max-width: 640px) { .sk-row > :nth-child(n+4) { display: none; } }
    @media (prefers-reduced-motion: reduce) { .sk { animation: none; } }
    @keyframes sk-shimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }
  `,
})
export class SkeletonComponent {
  readonly variant = input<SkeletonVariant>('table');
  readonly rows = input(6);
  readonly columns = input(6);
  readonly header = input(false);
  readonly image = input(false);
  readonly dark = input(false);
  /** Texte lu par les lecteurs d'écran. */
  readonly label = input('Chargement…');

  protected readonly rowList = computed(() => Array.from({ length: this.rows() }, (_, i) => i));
  protected readonly columnList = computed(() => Array.from({ length: this.columns() }, (_, i) => i));

  /** Largeurs variées mais stables, pour un rendu naturel. */
  protected width(row: number, column: number): number {
    return 50 + ((row * 17 + column * 23) % 36);
  }
}
