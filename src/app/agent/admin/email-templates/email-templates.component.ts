import { SkeletonComponent } from '../../../shared/components/skeleton/skeleton.component';
import { CommonModule, DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { AbstractControl, FormBuilder, FormsModule, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/services/auth.service';
import { AlertComponent } from '../../../shared/components/alert/alert.component';
import { ConfirmationService } from '../../../shared/components/confirmation/confirmation.service';
import {
  ClientEmailTemplateConfig,
  ClientEmailTemplateUpdateRequest,
  EmailTemplateCategory,
  extractPlaceholderTokens,
  isProformaNoticeCode,
} from './email-template.model';
import { EmailTemplateService } from './email-template.service';

type EditableTemplateField = keyof ClientEmailTemplateUpdateRequest;

function nonBlankValidator(control: AbstractControl): ValidationErrors | null {
  const value = String(control.value ?? '');
  return value.trim().length > 0 ? null : { required: true };
}

@Component({
  selector: 'app-email-templates',
  standalone: true,
  imports: [SkeletonComponent, CommonModule, FormsModule, ReactiveFormsModule, DatePipe, AlertComponent],
  templateUrl: './email-templates.component.html',
})
export class EmailTemplatesComponent implements OnInit {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly service = inject(EmailTemplateService);
  private readonly confirmation = inject(ConfirmationService);

  templates: ClientEmailTemplateConfig[] = [];
  selected: ClientEmailTemplateConfig | null = null;

  loading = true;
  saving = false;
  resetting = false;
  errorMessage = '';
  successMessage = '';
  copiedToken = '';

  searchKeyword = '';
  activeCategory: EmailTemplateCategory = 'ALL';

  private lastFocusedField: EditableTemplateField = 'sectionBody';
  private lastFocusedElement: HTMLInputElement | HTMLTextAreaElement | null = null;

  readonly form = this.fb.nonNullable.group({
    eyebrow: ['', [nonBlankValidator]],
    title: ['', [nonBlankValidator]],
    intro: [''],
    sectionTitle: ['', [nonBlankValidator]],
    sectionBody: ['', [nonBlankValidator]],
    footerNote: [''],
  });

  get accessDenied(): boolean {
    return !this.authService.hasRole('ROLE_SUPER_AGENT') && !this.authService.hasRole('ROLE_MASTER');
  }

  get selectedIsProformaNotice(): boolean {
    return isProformaNoticeCode(this.selected?.code);
  }

  get proformaNoticeCount(): number {
    return this.templates.filter(t => isProformaNoticeCode(t.code)).length;
  }

  get clientEmailCount(): number {
    return this.templates.filter(t => !isProformaNoticeCode(t.code)).length;
  }

  get filteredTemplates(): ClientEmailTemplateConfig[] {
    const kw = this.searchKeyword.trim().toLowerCase();
    return this.templates.filter(t => {
      const isNotice = isProformaNoticeCode(t.code);
      if (this.activeCategory === 'PROFORMA_NOTICE' && !isNotice) return false;
      if (this.activeCategory === 'CLIENT_EMAIL' && isNotice) return false;
      if (!kw) return true;
      return (
        t.code.toLowerCase().includes(kw) ||
        t.libelle.toLowerCase().includes(kw) ||
        t.title.toLowerCase().includes(kw) ||
        t.sectionTitle.toLowerCase().includes(kw) ||
        t.sectionBody.toLowerCase().includes(kw)
      );
    });
  }

  get clientEmailTemplates(): ClientEmailTemplateConfig[] {
    return this.filteredTemplates.filter(t => !isProformaNoticeCode(t.code));
  }

  get proformaNoticeTemplates(): ClientEmailTemplateConfig[] {
    return this.filteredTemplates.filter(t => isProformaNoticeCode(t.code));
  }

  get selectedPlaceholders(): string[] {
    return extractPlaceholderTokens(this.selected?.placeholdersDisponibles);
  }

  ngOnInit(): void {
    if (this.accessDenied) {
      this.loading = false;
      return;
    }
    this.load();
  }

  load(preferredCode?: string): void {
    this.loading = true;
    this.errorMessage = '';
    this.cdr.markForCheck();

    this.service
      .getAll()
      .pipe(
        finalize(() => {
          this.loading = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: list => {
          this.templates = [...(list ?? [])].sort((a, b) => a.code.localeCompare(b.code));
          const targetCode = preferredCode ?? this.selected?.code;
          const nextSelected =
            (targetCode ? this.templates.find(t => t.code === targetCode) : undefined) ??
            this.templates[0] ??
            null;
          if (nextSelected) {
            this.applySelection(nextSelected);
          } else {
            this.selected = null;
          }
          this.cdr.markForCheck();
        },
        error: (err: any) => {
          this.errorMessage = err?.error?.message || 'Impossible de charger les modèles d’emails et mentions.';
          this.cdr.markForCheck();
        },
      });
  }

  async selectTemplate(template: ClientEmailTemplateConfig): Promise<void> {
    if (this.saving || this.resetting) return;
    if (this.selected?.code === template.code) return;

    if (this.form.dirty) {
      const ok = await this.confirmation.confirm(
        'Vous avez des modifications non enregistrées sur ce modèle. Voulez-vous changer de modèle et ignorer ces modifications ?',
        {
          title: 'Modifications non enregistrées',
          confirmLabel: 'Changer de modèle',
          cancelLabel: 'Rester ici',
        },
      );
      if (!ok) return;
    }

    this.errorMessage = '';
    this.successMessage = '';
    this.applySelection(template);
    this.cdr.markForCheck();
  }

  private applySelection(template: ClientEmailTemplateConfig): void {
    this.selected = template;
    const isNotice = isProformaNoticeCode(template.code);
    this.form.reset({
      eyebrow: template.eyebrow ?? '',
      title: template.title ?? '',
      intro: isNotice ? '' : (template.intro ?? ''),
      sectionTitle: template.sectionTitle ?? '',
      sectionBody: template.sectionBody ?? '',
      footerNote: isNotice ? '' : (template.footerNote ?? ''),
    });
    this.form.markAsPristine();
    this.form.markAsUntouched();
    this.lastFocusedField = 'sectionBody';
    this.lastFocusedElement = null;
  }

  isProformaNotice(code: string): boolean {
    return isProformaNoticeCode(code);
  }

  isKeyGuaranteeTemplate(code: string): boolean {
    return code === 'VEHICULE_RESTITUE';
  }

  onFieldFocus(field: EditableTemplateField, event: FocusEvent): void {
    this.lastFocusedField = field;
    const el = event.target;
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      this.lastFocusedElement = el;
    }
  }

  insertPlaceholder(token: string): void {
    if (!this.selected || this.saving || this.resetting) return;

    let field = this.lastFocusedField;
    if (this.selectedIsProformaNotice && (field === 'intro' || field === 'footerNote')) {
      field = 'sectionBody';
    }

    const control = this.form.controls[field];
    const currentVal = String(control.value ?? '');
    const targetEl =
      this.lastFocusedElement &&
      this.lastFocusedField === field &&
      document.body.contains(this.lastFocusedElement)
        ? this.lastFocusedElement
        : null;

    let nextValue: string;
    let nextCursor: number;
    if (targetEl && typeof targetEl.selectionStart === 'number' && typeof targetEl.selectionEnd === 'number') {
      const start = targetEl.selectionStart;
      const end = targetEl.selectionEnd;
      nextValue = currentVal.slice(0, start) + token + currentVal.slice(end);
      nextCursor = start + token.length;
    } else {
      const needsSpace = currentVal.length > 0 && !/\s$/.test(currentVal);
      nextValue = currentVal + (needsSpace ? ' ' : '') + token;
      nextCursor = nextValue.length;
    }

    control.setValue(nextValue);
    control.markAsDirty();
    control.markAsTouched();

    this.copiedToken = token;
    setTimeout(() => {
      if (this.copiedToken === token) {
        this.copiedToken = '';
        this.cdr.markForCheck();
      }
    }, 1500);

    if (targetEl) {
      setTimeout(() => {
        targetEl.focus();
        targetEl.setSelectionRange(nextCursor, nextCursor);
      });
    }
    this.cdr.markForCheck();
  }

  discardChanges(): void {
    if (!this.selected || this.saving || this.resetting) return;
    this.applySelection(this.selected);
    this.errorMessage = '';
    this.cdr.markForCheck();
  }

  save(): void {
    if (!this.selected || this.saving || this.resetting) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.errorMessage = 'Veuillez renseigner tous les champs obligatoires (sans champ vide).';
      this.cdr.markForCheck();
      return;
    }

    const raw = this.form.getRawValue();
    const isNotice = this.selectedIsProformaNotice;
    const payload: ClientEmailTemplateUpdateRequest = {
      eyebrow: raw.eyebrow.trim(),
      title: raw.title.trim(),
      intro: isNotice ? '' : raw.intro,
      sectionTitle: raw.sectionTitle.trim(),
      sectionBody: raw.sectionBody.trim(),
      footerNote: isNotice ? '' : raw.footerNote,
    };

    const code = this.selected.code;
    this.saving = true;
    this.errorMessage = '';
    this.successMessage = '';
    this.cdr.markForCheck();

    this.service
      .update(code, payload)
      .pipe(
        finalize(() => {
          this.saving = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: updated => {
          this.replaceTemplate(updated);
          this.applySelection(updated);
          this.notifySuccess(`Modèle « ${updated.libelle} » enregistré.`);
        },
        error: (err: any) => {
          this.errorMessage = err?.error?.message || 'Impossible d’enregistrer ce modèle.';
          this.cdr.markForCheck();
        },
      });
  }

  async resetToDefault(): Promise<void> {
    if (!this.selected || this.saving || this.resetting) return;
    const target = this.selected;
    const confirmed = await this.confirmation.confirm(
      `Réinitialiser « ${target.libelle} » (${target.code}) avec le texte par défaut ? Vos personnalisations actuelles seront remplacées.`,
      {
        title: 'Réinitialiser le modèle',
        confirmLabel: 'Réinitialiser',
        cancelLabel: 'Annuler',
        danger: true,
      },
    );
    if (!confirmed) return;

    this.resetting = true;
    this.errorMessage = '';
    this.successMessage = '';
    this.cdr.markForCheck();

    this.service
      .reset(target.code)
      .pipe(
        finalize(() => {
          this.resetting = false;
          this.cdr.markForCheck();
        }),
      )
      .subscribe({
        next: restored => {
          this.replaceTemplate(restored);
          this.applySelection(restored);
          this.notifySuccess(`Modèle « ${restored.libelle} » réinitialisé par défaut.`);
        },
        error: (err: any) => {
          this.errorMessage = err?.error?.message || 'Impossible de réinitialiser ce modèle.';
          this.cdr.markForCheck();
        },
      });
  }

  private replaceTemplate(updated: ClientEmailTemplateConfig): void {
    const exists = this.templates.some(t => t.code === updated.code);
    this.templates = exists
      ? this.templates.map(t => (t.code === updated.code ? updated : t))
      : [...this.templates, updated].sort((a, b) => a.code.localeCompare(b.code));
  }

  private notifySuccess(message: string): void {
    this.successMessage = message;
    this.cdr.markForCheck();
    setTimeout(() => {
      if (this.successMessage === message) {
        this.successMessage = '';
        this.cdr.markForCheck();
      }
    }, 4000);
  }
}
