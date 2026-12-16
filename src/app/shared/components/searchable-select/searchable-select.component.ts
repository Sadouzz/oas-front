import { Component, Input, Output, EventEmitter, forwardRef, ElementRef, HostListener, NgZone, OnDestroy, OnInit } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR, FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-searchable-select',
  standalone: true,
  imports: [CommonModule, FormsModule],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => SearchableSelectComponent),
      multi: true
    }
  ],
  template: `
    <div class="relative w-full text-sm">
      <div class="relative cursor-pointer" (click)="toggleOpen()">
        <input type="text"
               [placeholder]="placeholder"
               [ngModel]="displayValue()"
               (ngModelChange)="onSearchChange($event)"
               (focus)="open = true"
               class="w-full px-3 py-2.5 rounded-xl border border-oas-line bg-oas-bg focus:outline-none focus:ring-2 focus:ring-oas-accent/40 transition text-oas-ink pr-14 truncate cursor-text"
               [class.bg-white]="open"
               [disabled]="disabled" />
        <div class="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5 text-oas-muted">
          @if ((allowClear || noneLabel) && value != null && !disabled) {
            <button type="button" (click)="clearSelection($event)"
                    class="p-0.5 hover:text-oas-bad text-oas-muted/70 hover:bg-red-50 rounded-full transition cursor-pointer"
                    title="Effacer la sélection">
              <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
              </svg>
            </button>
          }
          <div class="pointer-events-none">
            <svg class="w-4 h-4 transition-transform" [class.rotate-180]="open" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/>
            </svg>
          </div>
        </div>
      </div>
      
      @if (open) {
        <div class="absolute z-50 w-full bg-white border border-oas-line rounded-xl max-h-60 overflow-y-auto overflow-x-hidden"
             [ngClass]="dropUp ? 'bottom-full mb-1.5 shadow-2xl' : 'top-full mt-1 shadow-xl'">
          @if (noneLabel || allowClear) {
            <div (click)="selectOption(null)"
                 class="px-3 py-2.5 cursor-pointer transition border-b border-oas-line/50 flex items-center justify-between text-xs"
                 [ngClass]="value == null ? 'bg-slate-100 text-slate-800 font-bold' : 'text-slate-500 hover:bg-slate-50'">
              <div class="flex items-center gap-2">
                <span class="w-2 h-2 rounded-full border border-slate-400"></span>
                <span class="italic font-medium">{{ noneLabel || 'Aucun' }}</span>
              </div>
              @if (value == null) {
                <svg class="w-4 h-4 text-slate-600 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/>
                </svg>
              }
            </div>
          }
          @if (filteredOptions().length === 0) {
            <div class="px-3 py-3 text-oas-muted text-center text-xs">Aucun résultat</div>
          } @else {
            @for (opt of filteredOptions(); track (opt && opt[bindValue] != null ? opt[bindValue] : $index)) {
              <div (click)="selectOption(opt)"
                   class="px-3 py-2.5 cursor-pointer transition border-b border-oas-line/50 last:border-0 flex items-center justify-between"
                   [ngClass]="isSelected(opt) 
                     ? 'bg-oas-accent-bg text-oas-accent-dark font-bold hover:bg-oas-accent-bg/80' 
                     : 'text-oas-ink hover:bg-oas-bg'">
                <span>{{ getLabel(opt) }}</span>
                @if (isSelected(opt)) {
                  <svg class="w-4 h-4 text-oas-accent flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/>
                  </svg>
                }
              </div>
            }
          }

          @if (addNewLabel) {
            <div (click)="onAddNewClick($event)"
                 class="px-3 py-2.5 bg-slate-50 hover:bg-oas-accent/10 text-oas-accent font-semibold cursor-pointer transition border-t border-oas-line sticky bottom-0 flex items-center gap-2 text-xs">
              <div class="w-4 h-4 rounded-full bg-oas-accent/15 text-oas-accent flex items-center justify-center flex-shrink-0">
                <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4" />
                </svg>
              </div>
              <span class="truncate">{{ addNewLabel }}</span>
            </div>
          }
        </div>
      }
    </div>
  `
})
export class SearchableSelectComponent implements ControlValueAccessor, OnInit, OnDestroy {
  @Input() options: any[] = [];
  @Input() bindValue: string = 'id';
  @Input() bindLabel: string | ((opt: any) => string) = 'nom';
  @Input() placeholder: string = 'Sélectionner...';
  @Input() serverSearch: boolean = false;
  @Input() addNewLabel?: string;
  @Input() dropUp: boolean = false;
  @Input() allowClear: boolean = false;
  @Input() noneLabel?: string;
  @Output() change = new EventEmitter<any>();
  @Output() search = new EventEmitter<string>();
  @Output() addNew = new EventEmitter<void>();

  value: any = null;
  selectedOption: any = null;
  disabled = false;
  open = false;
  searchTerm: string | null = null;

  onChange: any = () => {};
  onTouch: any = () => {};

  constructor(private eRef: ElementRef, private zone: NgZone) {}

  // Écoute en phase de capture : fonctionne même si un parent (modale, carte...)
  // fait stopPropagation() sur ses clics.
  private readonly outsidePointerListener = (event: Event) => {
    if (!this.open) return;
    if (!this.eRef.nativeElement.contains(event.target as Node)) {
      this.zone.run(() => this.close());
    }
  };

  ngOnInit(): void {
    this.zone.runOutsideAngular(() =>
      document.addEventListener('pointerdown', this.outsidePointerListener, true));
  }

  ngOnDestroy(): void {
    document.removeEventListener('pointerdown', this.outsidePointerListener, true);
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    if (this.open) this.close();
  }

  // Fermeture quand le focus quitte le composant (touche Tab)
  @HostListener('focusout', ['$event'])
  onFocusOut(event: FocusEvent) {
    const next = event.relatedTarget as Node | null;
    if (this.open && next && !this.eRef.nativeElement.contains(next)) {
      this.close();
    }
  }

  getLabel(opt: any): string {
    if (!opt) return '';
    if (typeof opt === 'string') return opt;
    if (typeof this.bindLabel === 'function') {
      return this.bindLabel(opt);
    }
    return opt[this.bindLabel] ?? '';
  }

  isSelected(opt: any): boolean {
    if (this.value === null || this.value === undefined || opt === null || opt === undefined) return false;
    if (typeof opt === 'string' || typeof opt === 'number') return this.value == opt;
    return this.value == opt[this.bindValue];
  }

  displayValue(): string {
    if (this.open && this.searchTerm !== null) {
      return this.searchTerm;
    }
    if (this.value !== null && this.value !== undefined) {
      const selected = (this.options || []).find(o => {
        if (!o) return false;
        if (typeof o === 'string' || typeof o === 'number') return o == this.value;
        return o[this.bindValue] == this.value;
      }) || (this.selectedOption && (this.selectedOption[this.bindValue] == this.value || this.selectedOption == this.value) ? this.selectedOption : null);
      return selected ? this.getLabel(selected) : (typeof this.value === 'string' ? this.value : '');
    }
    return '';
  }

  filteredOptions() {
    const list = this.options || [];
    if (this.serverSearch || !this.searchTerm) return list;
    const term = this.searchTerm.trim().toLowerCase();
    return list.filter(o => {
      if (!o) return false;
      const label = this.getLabel(o).toLowerCase();
      if (label.includes(term)) return true;
      if (typeof o === 'object') {
        const ref = (o.reference || '').toLowerCase();
        const des = (o.designation || o.description || '').toLowerCase();
        const nom = (o.nom || o.prenom || o.matricule || o.immatriculation || '').toLowerCase();
        if (ref.includes(term) || des.includes(term) || nom.includes(term)) return true;
      }
      return false;
    });
  }

  onSearchChange(term: string) {
    this.searchTerm = term;
    this.open = true;
    this.search.emit(term);
    if (term === '') {
      this.selectOption(null);
    }
  }

  toggleOpen() {
    if (this.disabled) return;
    this.open = true;
    this.searchTerm = null;
  }

  close() {
    this.open = false;
    this.searchTerm = null;
    this.onTouch();
  }

  onAddNewClick(event: MouseEvent) {
    event.stopPropagation();
    event.preventDefault();
    this.close();
    this.addNew.emit();
  }

  clearSelection(event: MouseEvent) {
    event.stopPropagation();
    event.preventDefault();
    this.selectOption(null);
  }

  selectOption(opt: any) {
    this.selectedOption = opt;
    if (opt == null) {
      this.value = null;
    } else if (typeof opt === 'string') {
      this.value = opt;
    } else {
      this.value = opt[this.bindValue] !== undefined ? opt[this.bindValue] : opt;
    }
    this.onChange(this.value);
    this.change.emit(this.value);
    this.close();
  }

  writeValue(obj: any): void {
    this.value = obj;
    if (obj == null) {
      this.selectedOption = null;
    }
  }
  registerOnChange(fn: any): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: any): void {
    this.onTouch = fn;
  }
  setDisabledState?(isDisabled: boolean): void {
    this.disabled = isDisabled;
  }
}
