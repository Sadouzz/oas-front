import { SkeletonComponent } from '../../../../../shared/components/skeleton/skeleton.component';
import { Component, inject, OnInit, ChangeDetectorRef, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { OrdreReparationService } from '../../../ordre-reparation.service';
import { AlertComponent } from '../../../../../shared/components/alert/alert.component';
import { OrdreReparation } from '../../../../../shared/models';

@Component({
  selector: 'app-step-livraison',
  standalone: true,
  imports: [SkeletonComponent, CommonModule, FormsModule, RouterLink, AlertComponent],
  templateUrl: './step-livraison.component.html'
})
export class StepLivraisonComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private ordreService = inject(OrdreReparationService);
  private cdr = inject(ChangeDetectorRef);

  ordreId!: number;
  loadedOrdre: OrdreReparation | null = null;

  loading = true;
  saving = false;
  errorMessage = '';
  successMessage = '';
  garantieMois = 1;
  conditionsOuvertes = false;
  conditionsLues = false;
  conditionsApprouvees = false;
  signatureDessinee = false;
  private dessinEnCours = false;
  private canvas?: HTMLCanvasElement;
  private ctx?: CanvasRenderingContext2D | null;

  @ViewChild('signatureCanvas') set signatureCanvas(ref: ElementRef<HTMLCanvasElement> | undefined) {
    this.canvas = ref?.nativeElement;
    this.ctx = this.canvas?.getContext('2d');
    if (this.ctx) {
      this.ctx.lineWidth = 2;
      this.ctx.lineCap = 'round';
      this.ctx.strokeStyle = '#102a43';
    }
  }

  garantieValide(): boolean {
    return Number.isInteger(this.garantieMois) && this.garantieMois >= 1 && this.garantieMois <= 120;
  }

  /** Changer la garantie invalide l'approbation : le client doit relire les conditions. */
  changerGarantie(valeur: number): void {
    this.garantieMois = valeur;
    if (this.conditionsApprouvees) {
      this.conditionsApprouvees = false;
      this.conditionsLues = false;
      this.signatureDessinee = false;
    }
  }

  ouvrirConditions(): void {
    if (!this.garantieValide()) {
      this.errorMessage = 'Indiquez une garantie entre 1 et 120 mois.';
      return;
    }
    this.errorMessage = '';
    this.conditionsLues = this.conditionsApprouvees;
    this.conditionsOuvertes = true;
  }

  fermerConditions(): void { this.conditionsOuvertes = false; }

  approuverConditions(): void {
    if (!this.conditionsLues) return;
    this.conditionsApprouvees = true;
    this.conditionsOuvertes = false;
  }

  commencerSignature(event: MouseEvent | TouchEvent): void {
    if (!this.canvas || !this.ctx) return;
    event.preventDefault();
    this.dessinEnCours = true;
    const p = this.position(event);
    this.ctx.beginPath();
    this.ctx.moveTo(p.x, p.y);
  }

  dessinerSignature(event: MouseEvent | TouchEvent): void {
    if (!this.dessinEnCours || !this.ctx) return;
    event.preventDefault();
    const p = this.position(event);
    this.ctx.lineTo(p.x, p.y);
    this.ctx.stroke();
    this.signatureDessinee = true;
  }

  terminerSignature(): void { this.dessinEnCours = false; }

  effacerSignature(): void {
    if (this.canvas && this.ctx) this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.signatureDessinee = false;
  }

  private position(event: MouseEvent | TouchEvent): { x: number; y: number } {
    const rect = this.canvas!.getBoundingClientRect();
    const point = event instanceof MouseEvent ? event : event.touches[0];
    return { x: (point.clientX - rect.left) * this.canvas!.width / rect.width,
      y: (point.clientY - rect.top) * this.canvas!.height / rect.height };
  }

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id') || this.route.parent?.snapshot.paramMap.get('id');
    if (!idParam) {
      this.router.navigate(['/app/ordres-reparation']);
      return;
    }
    this.ordreId = +idParam;
    this.loadData();
  }

  loadData(): void {
    this.loading = true;
    this.ordreService.getById(this.ordreId).subscribe({
      next: (o: OrdreReparation) => {
        this.loadedOrdre = o;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.loading = false;
        this.errorMessage = err.error?.message || 'Erreur chargement ordre.';
        this.cdr.markForCheck();
      }
    });
  }

  validateStep(): void {
    this.livrerVehicule();
  }

  livrerVehicule(): void {
    if (!this.conditionsApprouvees) {
      this.errorMessage = 'Le client doit lire et approuver les conditions de livraison avant de signer.';
      return;
    }
    if (!this.canvas || !this.signatureDessinee || !this.garantieValide()) {
      this.errorMessage = 'La signature et une garantie entre 1 et 120 mois sont obligatoires.';
      return;
    }
    this.saving = true;
    this.errorMessage = '';
    this.ordreService.restituerVehicule(this.ordreId, this.canvas.toDataURL('image/png'), this.garantieMois).subscribe({
      next: () => {
        this.saving = false;
        this.successMessage = 'Véhicule livré au client. Un email lui a été envoyé avec sa facture (ou sa note de prix).';
        if (this.loadedOrdre) {
          this.loadedOrdre.statut = 'LIVRE';
        }
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.saving = false;
        this.errorMessage = err.error?.message || 'Erreur lors de la livraison.';
        this.cdr.markForCheck();
      }
    });
  }
}
