import { SkeletonComponent } from '../../../shared/components/skeleton/skeleton.component';
import { AuthService } from '../../../core/services/auth.service';
import { Component, inject, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule, NgClass } from '@angular/common';
import { ActivatedRoute, Router, RouterLink, RouterOutlet, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { Subscription } from 'rxjs';
import { OrdreReparationService } from '../ordre-reparation.service';
import { AlertComponent } from '../../../shared/components/alert/alert.component';
import { OrdreReparation, StatutOrdre, VehiculeModel, STATUT_ETAPES, getEtapeFromStatut, getStepPathFromStatut } from '../../../shared/models';

export const STEP_ROUTES: { step: number; path: string; statut: StatutOrdre; label: string }[] = [
  { step: 1, path: 'reception', statut: 'RECEPTION', label: 'Réception' },
  { step: 2, path: 'diagnostic', statut: 'DIAGNOSTIC', label: 'Chef Atelier' },
  { step: 3, path: 'pieces-mo', statut: 'PIECES_MO', label: 'OR' },
  { step: 4, path: 'proforma', statut: 'PROFORMA', label: 'Proforma' },
  { step: 5, path: 'ordre-travail', statut: 'ORDRE_DE_TRAVAIL', label: 'Ordre de Travail' },
  { step: 6, path: 'bl', statut: 'BL', label: 'Paiement' },
  { step: 7, path: 'facturation', statut: 'FACTURATION', label: 'Facturation' },
  { step: 8, path: 'livraison', statut: 'LIVRE', label: 'Livré' },
];

@Component({
  selector: 'app-ordre-reparation-detail',
  standalone: true,
  imports: [
    SkeletonComponent,
    CommonModule,
    NgClass,
    RouterLink,
    RouterOutlet
  ],
  templateUrl: './ordre-reparation-detail.component.html'
})
export class OrdreReparationDetailComponent implements OnInit, OnDestroy {
  readonly permissionAuth = inject(AuthService);
  private cdr = inject(ChangeDetectorRef);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private service = inject(OrdreReparationService);
  private routerSub?: Subscription;

  ordreId!: number;
  loadedOrdre: OrdreReparation | null = null;
  selectedVehicule: VehiculeModel | null = null;
  loading = true;
  pollInterval: any;
  hasDiagnostic = false;

  currentStep = 1;
  statutSteps = STEP_ROUTES;
  activeChild: any = null;

  get isLockedByOt(): boolean {
    return !!this.loadedOrdre?.hasOrdreTravail || !!this.activeChild?.isReadOnly;
  }

  getStepLabel(step: { step: number; label: string }): string {
    if (step.step === 7 && this.currentStep === 7 && this.activeChild) {
      if (this.activeChild.noteDePrix || this.activeChild.data?.typeDocument === 'NOTE_DE_PRIX') {
        return 'Note de prix';
      }
      if (this.activeChild.facture || this.activeChild.data?.typeDocument === 'FACTURE') {
        return 'Facture';
      }
    }
    return step.label;
  }

  onActivate(componentRef: any): void {
    this.activeChild = componentRef;
    if (typeof componentRef?.refreshProformaStatus === 'function') {
      componentRef.onProformaUpdated = () => this.loadOrdreSilently();
    }
    if (typeof componentRef?.saveStep2ThenGoNext === 'function') {
      componentRef.onStepCompleted = () => {
        if (this.loadedOrdre) this.loadedOrdre.statut = 'PIECES_MO';
        this.cdr.markForCheck();
      };
    }
    this.cdr.markForCheck();
  }

  isNextStepDisabled(): boolean {
    if (this.activeChild?.saving || this.activeChild?.loading || this.activeChild?.technicienToggling != null) return true;
    if (this.currentStep === 2) {
      const techniciens = this.activeChild?.selectedTechniciens
        ?? this.loadedOrdre?.diagnostic?.technicienIds
        ?? (this.loadedOrdre?.diagnostic?.technicienId ? [this.loadedOrdre.diagnostic.technicienId] : []);
      return !techniciens.length;
    }
    if (this.currentStep === 3) {
      if (this.activeChild) {
        return !this.activeChild.hasAtLeastOneItem;
      }
      return !(this.loadedOrdre?.hasPiecesMo);
    }
    if (this.currentStep === 4) {
      return !this.activeChild?.isProformaValide;
    }
    if (this.currentStep === 5) {
      if (this.activeChild) {
        return !this.activeChild.isOtTermine;
      }
      return true;
    }
    return false;
  }

  validerEtapeCourante(): void {
    if (this.isLockedByOt && this.currentStep <= 3) {
      this.nextStep();
      return;
    }
    if (this.currentStep === 2) {
      const techniciens = this.activeChild?.selectedTechniciens
        ?? this.loadedOrdre?.diagnostic?.technicienIds
        ?? (this.loadedOrdre?.diagnostic?.technicienId ? [this.loadedOrdre.diagnostic.technicienId] : []);
      if (!techniciens.length) {
        return;
      }
      if (this.activeChild && typeof this.activeChild.saveStep2ThenGoNext === 'function') {
        this.activeChild.saveStep2ThenGoNext();
      }
      return;
    }
    if (this.currentStep === 3) {
      const canProceed = this.activeChild ? this.activeChild.hasAtLeastOneItem : true;
      if (!canProceed) {
        if (this.activeChild) {
          this.activeChild.errorMessage = "Veuillez ajouter au moins une pièce détachée ou une prestation de main-d'œuvre pour continuer.";
          this.activeChild.cdr?.markForCheck();
        }
        return;
      }
    }
    if (this.currentStep === 4) {
      if (!this.activeChild?.isProformaValide) {
        return;
      }
      if (this.activeChild && typeof this.activeChild.passerEtapeSuivante === 'function') {
        this.activeChild.passerEtapeSuivante();
        return;
      }
    }
    if (this.currentStep === 5) {
      if (this.activeChild && !this.activeChild.isOtTermine) {
        this.activeChild.errorMessage = "L'Ordre de Travail doit être au statut TERMINE pour pouvoir passer au BL.";
        this.activeChild.cdr?.markForCheck();
        return;
      }
      if (this.activeChild && typeof this.activeChild.passerAuPaiement === 'function') {
        this.activeChild.passerAuPaiement();
        return;
      }
    }
    if (this.activeChild && typeof this.activeChild.validateStep === 'function') {
      this.activeChild.validateStep();
    } else {
      this.nextStep();
    }
  }

  getActionLabel(): string {
    if (this.isLockedByOt && this.currentStep <= 3) {
      switch (this.currentStep) {
        case 1:
          return 'Étape suivante (Chef Atelier)';
        case 2:
          return 'Étape suivante (OR)';
        case 3:
          return 'Étape suivante (Proforma)';
      }
    }
    switch (this.currentStep) {
      case 1:
        return 'Valider la réception';
      case 2:
        return 'Passer à l’OR';
      case 3:
        return 'Valider l’OR';
      case 4:
        return 'Passer à l\'Ordre de Travail';
      case 5:
        return 'Passer au BL';
      case 6:
        return 'Valider le BL';
      case 7:
        return 'Choisir le parcours de facturation';
      case 8:
        return 'Clôturer la livraison';
      default:
        return 'Étape suivante';
    }
  }

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id');
    if (!idParam) {
      this.router.navigate(['/app/ordres-reparation']);
      return;
    }
    this.ordreId = +idParam;
    this.loadOrdre();
    this.updateCurrentStepFromUrl();

    this.routerSub = this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe(() => {
      this.updateCurrentStepFromUrl();
      this.loadOrdreSilently();
    });

    //recupere les details chaque 8 secondes
    //this.startPolling();
  }

  ngOnDestroy(): void {
    this.routerSub?.unsubscribe();
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
    }
  }

  startPolling(): void {
    this.pollInterval = setInterval(() => {
      this.loadOrdreSilently();
    }, 8000);
  }

  loadOrdreSilently(): void {
    if (!this.ordreId) return;
    const url = this.router.url;
    if (!url.includes(`/ordres-reparation/${this.ordreId}`)) return;
    this.service.getSummary(this.ordreId).subscribe({
      next: (res: any) => {
        const o = res?.data || res;
        this.loadedOrdre = o;
        this.selectedVehicule = o?.vehicule as any;
        this.hasDiagnostic = !!o?.hasDiagnostic;
        this.cdr.markForCheck();
        const lastSegment = this.router.url.split('?')[0].split('/').pop() || '';
        if (o?.hasOrdreTravail && ['reception', 'diagnostic', 'pieces-mo'].includes(lastSegment)) {
          this.router.navigate(['/app/ordres-reparation', this.ordreId, 'proforma'], { replaceUrl: true });
          return;
        }
        if (!this.hasAutoRedirected && (lastSegment === this.ordreId.toString() || lastSegment === 'reception')) {
          return;
        }
      }
    });
  }

  private hasAutoRedirected = false;

  loadOrdre(): void {
    this.loading = true;
    this.service.getSummary(this.ordreId).subscribe({
      next: (res: any) => {
        const o = res?.data || res;
        this.loadedOrdre = o;
        this.selectedVehicule = o?.vehicule as any;
        this.hasDiagnostic = !!o?.hasDiagnostic;
        this.loading = false;
        this.cdr.markForCheck();

        const urlClean = this.router.url.split('?')[0];
        const segments = urlClean.split('/');
        const lastSegment = segments[segments.length - 1];

        if (o?.hasOrdreTravail && ['reception', 'diagnostic', 'pieces-mo'].includes(lastSegment)) {
          this.router.navigate(['/app/ordres-reparation', this.ordreId, 'proforma'], { replaceUrl: true });
          return;
        }

        if (!this.hasAutoRedirected && (lastSegment === this.ordreId.toString() || lastSegment === 'reception')) {
          this.hasAutoRedirected = true;
          if (lastSegment === this.ordreId.toString() || lastSegment === 'reception') {
            if (o?.statut && o.statut !== 'RECEPTION' && o.statut !== 'A_FAIRE') {
              const targetPath = !o?.hasOrdreTravail && this.statutToStep(o?.statut) >= 5
                ? 'proforma'
                : this.statutToPath(o.statut);
              if (targetPath !== lastSegment) {
                this.router.navigate(['/app/ordres-reparation', this.ordreId, targetPath], { replaceUrl: true });
              }
            } else if (o?.hasDiagnostic) {
              this.router.navigate(['/app/ordres-reparation', this.ordreId, 'diagnostic'], { replaceUrl: true });
            }
          }
        }
      },
      error: (err) => {
        console.error('Erreur chargement ordre', err);
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  updateCurrentStepFromUrl(): void {
    const url = this.router.url;
    const found = STEP_ROUTES.find(s => url.includes(`/${s.path}`));
    if (found) {
      this.currentStep = found.step;
    } else {
      this.currentStep = 1;
    }
    this.cdr.markForCheck();
  }

  statutToPath(s?: string | null): string {
    return getStepPathFromStatut(s);
  }

  statutToStep(s?: string | null): number {
    return getEtapeFromStatut(s);
  }

  get maxAllowedStep(): number {
    let s = this.loadedOrdre?.statut || 'RECEPTION';
    if ((s === 'RECEPTION' || s === 'A_FAIRE') && (this.hasDiagnostic || this.loadedOrdre?.diagnostic)) {
      s = 'DIAGNOSTIC';
    }
    const statutEtape = this.statutToStep(s);
    if (this.loadedOrdre?.hasOrdreTravail) return Math.max(5, statutEtape);
    return !this.loadedOrdre?.hasOrdreTravail && statutEtape >= 5 ? 4 : statutEtape;
  }

  goToStep(n: number): void {
    // Dès le passage à l'Ordre de Travail, seules les étapes Proforma et suivantes restent accessibles.
    if (this.loadedOrdre?.hasOrdreTravail && n < 4) {
      this.router.navigate(['/app/ordres-reparation', this.ordreId, 'proforma']);
      return;
    }
    if (n > this.maxAllowedStep) return;
    const target = STEP_ROUTES.find(s => s.step === n);
    if (target) {
      this.router.navigate(['/app/ordres-reparation', this.ordreId, target.path]);
    }
  }

  prevStep(): void {
    if (this.currentStep > 1) {
      this.goToStep(this.currentStep - 1);
    }
  }

  nextStep(): void {
    if (this.currentStep < 8) {
      this.goToStep(this.currentStep + 1);
    }
  }
}
