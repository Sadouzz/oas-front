import { SkeletonComponent } from '../../shared/components/skeleton/skeleton.component';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { ProformaEmailDecisionService, ProformaEmailDecisionInfo } from '../../shared/services/proforma-email-decision.service';

@Component({
  selector: 'app-proforma-decision',
  standalone: true,
  imports: [SkeletonComponent, CommonModule],
  templateUrl: './proforma-decision.component.html',
})
export class ProformaDecisionComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private service = inject(ProformaEmailDecisionService);
  private cdr = inject(ChangeDetectorRef);

  token = '';
  info: ProformaEmailDecisionInfo | null = null;
  loading = true;
  submitting = false;
  errorMessage = '';
  successMessage = '';

  ngOnInit(): void {
    this.route.queryParamMap.subscribe(params => {
      this.token = params.get('token') || '';
      if (!this.token) {
        this.loading = false;
        if (!this.successMessage) this.errorMessage = 'Le lien de décision est incomplet.';
        this.cdr.markForCheck();
        return;
      }
      this.loading = true;
      this.service.getInfo(this.token).subscribe({
        next: info => { this.info = info; this.loading = false; this.cdr.markForCheck(); },
        error: err => {
          this.loading = false;
          this.errorMessage = err.status === 400 || err.status === 404
            ? (err.error?.message || 'Ce lien est invalide ou a expiré. Contactez votre atelier.')
            : 'Impossible de vérifier ce lien pour le moment. Réessayez ou contactez votre atelier.';
          this.cdr.markForCheck();
        },
      });
    });
  }

  get accepts(): boolean {
    return this.info?.action === 'ACCEPTER';
  }

  confirmerChoix(): void {
    if (!this.token || !this.info || this.submitting) return;
    this.submitting = true;
    this.errorMessage = '';
    this.service.respond(this.token).subscribe({
      next: result => {
        this.submitting = false;
        this.successMessage = result.message;
        this.info = null;
        this.router.navigate([], { relativeTo: this.route, queryParams: { token: null }, queryParamsHandling: 'merge', replaceUrl: true });
        this.cdr.markForCheck();
      },
      error: err => {
        this.submitting = false;
        this.errorMessage = err.error?.message || 'Votre choix n’a pas pu être enregistré. Contactez votre atelier.';
        this.cdr.markForCheck();
      },
    });
  }

  formatMontant(value: number | null): string {
    return new Intl.NumberFormat('fr-FR').format(Number(value) || 0);
  }
}
