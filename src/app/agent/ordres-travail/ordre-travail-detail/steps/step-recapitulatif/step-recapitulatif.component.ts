import { SkeletonComponent } from '../../../../../shared/components/skeleton/skeleton.component';
import { AuthService } from '../../../../../core/services/auth.service';
import { Component, inject, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpClient, HttpContext } from '@angular/common/http';
import { PdfViewerService } from '../../../../../shared/components/pdf-viewer/pdf-viewer.service';
import { PUBLIC_REQUEST } from '../../../../../core/interceptors/auth.interceptor';
import { environment } from '../../../../../../environments/environment';
import { of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { OrdreTravailService } from '../../../ordre-travail.service';
import { FormsModule } from '@angular/forms';
import { StepRecapitulatifResponseDto, StatutOrdreTravail, PieceApprovisionnementDto, TechnicienSummary } from '../../../models/ordre-travail.model';
import { TechnicienService } from '../../../../techniciens/technicien.service';
import { Technicien, Specialite, extractContent } from '../../../../../shared/models';
import { AlertComponent } from '../../../../../shared/components/alert/alert.component';

export const SPECIALITES_TECHNICIEN: { value: Specialite; label: string }[] = [
  { value: 'MECANIQUE_GENERALE', label: 'Mécanique générale' },
  { value: 'ELECTRICITE_AUTO', label: 'Électricité auto' },
  { value: 'CARROSSERIE_PEINTURE', label: 'Carrosserie / Peinture' },
  { value: 'TOLERIE', label: 'Tôlerie' },
  { value: 'CLIMATISATION', label: 'Climatisation' },
  { value: 'DIAGNOSTIC_ELECTRONIQUE', label: 'Diagnostic électronique' },
  { value: 'PNEUMATIQUE', label: 'Pneumatique' },
];
import { OrdreReparationService } from '../../../../ordres-reparation/ordre-reparation.service';
import { DiagnosticService } from '../../../../diagnostics/diagnostic.service';
import { FicheAtelierService } from '../../../../fiches-atelier/fiche-atelier.service';
import { FicheAtelierDetailsResponse } from '../../../../fiches-atelier/models/fiche-atelier.model';
import { OrdreReparation } from '../../../../ordres-reparation/models/ordre-reparation.model';
import { StepReceptionResponseDto } from '../../../../ordres-reparation/models/responses/step-reception-response.dto';
import { StepDiagnosticResponseDto } from '../../../../ordres-reparation/models/responses/step-diagnostic-response.dto';
import { DiagnosticResponse, PieceJointeDiagnostic, RemarqueDiagnostic } from '../../../../diagnostics/models/diagnostic.model';

@Component({
  selector: 'app-step-recapitulatif',
  standalone: true,
  imports: [SkeletonComponent, CommonModule, AlertComponent, DatePipe, FormsModule],
  templateUrl: './step-recapitulatif.component.html',
  styleUrls: ['./step-recapitulatif.component.css']
})
export class StepRecapitulatifComponent implements OnInit {
  readonly permissionAuth = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private otService = inject(OrdreTravailService);
  private ordreReparationService = inject(OrdreReparationService);
  private diagnosticService = inject(DiagnosticService);
  private ficheAtelierService = inject(FicheAtelierService);
  private technicienService = inject(TechnicienService);
  private http = inject(HttpClient);
  private pdfViewer = inject(PdfViewerService);
  private cdr = inject(ChangeDetectorRef);

  // Options d'export / téléchargement / impression de la fiche
  downloadLayoutKey: 'AVEC_ENTETE' | 'SANS_ENTETE' = 'AVEC_ENTETE';
  downloadPrixMode: 'SANS_PRIX' | 'AVEC_PRIX' = 'SANS_PRIX';
  fichePdfEnCours = false;

  // Techniciens affectés & gestion de l'équipe
  techniciensAffectes: TechnicienSummary[] = [];
  allTechniciens: Technicien[] = [];
  selectedTechnicienIds: number[] = [];
  showAssignModal = false;
  savingTechniciens = false;
  technicienSearchTerm = '';
  technicienFiltreSpecialite: Specialite | '' = '';
  readonly specialitesTechnicien = SPECIALITES_TECHNICIEN;

  otId!: number;
  data: StepRecapitulatifResponseDto | null = null;
  loading = true;
  advancing = false;
  errorMessage = '';
  successMessage = '';

  // Données issues de l'Ordre de Réparation lié & Fiche Atelier
  ordreReparation: OrdreReparation | null = null;
  stepReception: StepReceptionResponseDto | null = null;
  ficheAtelier: FicheAtelierDetailsResponse | null = null;
  stepDiagnostic: StepDiagnosticResponseDto | null = null;
  diagnosticFromService: DiagnosticResponse | null = null;
  loadingOrData = false;

  // Prévisualisation document (Lightbox modal)
  autoPrint = false;

  // Modal de confirmation en cas de pièces manquantes (rupture)
  showRuptureConfirmModal = false;

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id') || this.route.parent?.snapshot.paramMap.get('id');
    if (!idParam) {
      this.router.navigate(['/app/ordres-travail']);
      return;
    }
    this.otId = +idParam;

    if (this.route.snapshot.queryParamMap.get('print') === 'true') {
      this.autoPrint = true;
    }

    this.loadData();
    this.chargerTechniciensAffectes();
    this.chargerTousLesTechniciens();
  }

  loadData(): void {
    this.loading = true;
    this.otService.getStepRecapitulatif(this.otId).subscribe({
      next: (res) => {
        this.data = res;
        this.loading = false;
        this.associerDatesSaisieAuxPieces();
        this.loadOrdreReparationData(res);
        this.cdr.markForCheck();

        if (this.autoPrint) {
          setTimeout(() => {
            this.imprimer();
          }, 600);
        }
      },
      error: (err) => {
        this.loading = false;
        this.errorMessage = err.error?.message || 'Erreur lors du chargement du récapitulatif.';
        this.cdr.markForCheck();
      }
    });
  }

  loadOrdreReparationData(res: StepRecapitulatifResponseDto): void {
    // Si l'OR est déjà embarqué dans la réponse
    if ((res as any)?.ordreReparation && typeof (res as any).ordreReparation === 'object') {
      this.ordreReparation = (res as any).ordreReparation;
      if (this.ordreReparation?.ficheAtelier) {
        this.ficheAtelier = this.ordreReparation.ficheAtelier;
      }
    }

    const orId = res.ordreReparationId || (res as any)?.ordreReparation?.id;
    if (orId) {
      this.fetchOrDetails(orId);
    } else {
      // Fallback: chercher dans le summary de l'OT si l'ID n'était pas dans le step-recapitulatif
      this.otService.getSummary(this.otId).subscribe({
        next: (ot) => {
          const fallbackOrId = ot.ordreReparationId || (ot as any)?.ordreReparation?.id;
          if (fallbackOrId) {
            this.fetchOrDetails(fallbackOrId);
          }
        }
      });
    }
  }

  fetchOrDetails(orId: number): void {
    this.loadingOrData = true;

    // 1. Récupération de l'OR complet (travaux demandés, défauts constatés, fiche atelier)
    this.ordreReparationService.getById(orId).pipe(catchError(() => of(null))).subscribe({
      next: (ordre) => {
        if (ordre) {
          this.ordreReparation = ordre;
          if (ordre.ficheAtelier) {
            this.ficheAtelier = ordre.ficheAtelier;
          }
          const faId = (ordre as any).ficheAtelierId || ordre.ficheAtelier?.id;
          if (faId && !this.ficheAtelier) {
            this.fetchFicheAtelier(faId);
          }
        }
        this.loadingOrData = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loadingOrData = false;
        this.cdr.markForCheck();
      }
    });

    // 2. Récupération du Step 1 (Réception) de l'OR (qui contient descriptionTravaux, ficheAtelier, lignesTravaux...)
    this.ordreReparationService.getStepReception(orId).pipe(catchError(() => of(null))).subscribe({
      next: (stepRec) => {
        if (stepRec) {
          this.stepReception = stepRec;
          if (stepRec.ficheAtelier) {
            this.ficheAtelier = stepRec.ficheAtelier;
          }
          const faId = stepRec.ficheAtelierId || (stepRec as any).ficheAtelier?.id;
          if (faId && !this.ficheAtelier) {
            this.fetchFicheAtelier(faId);
          }
          this.cdr.markForCheck();
        }
      }
    });

    // 3. Récupération du diagnostic de l'OR (remarques techniciens, documents et photos)
    this.ordreReparationService.getStepDiagnostic(orId).pipe(catchError(() => of(null))).subscribe({
      next: (diagDto) => {
        if (diagDto) {
          this.stepDiagnostic = diagDto;
          this.cdr.markForCheck();
        }
      },
      error: () => {
        // Fallback avec le diagnosticService direct
        this.diagnosticService.getByOrdreReparationId(orId).pipe(catchError(() => of(null))).subscribe({
          next: (diagResp) => {
            if (diagResp) {
              this.diagnosticFromService = diagResp;
              this.cdr.markForCheck();
            }
          }
        });
      }
    });

    // 4. Récupération des lignes Step 3 (Pièces & MO) de l'OR pour les horodatages précis
    this.ordreReparationService.getStepPiecesMo(orId).pipe(catchError(() => of(null))).subscribe({
      next: (stepPieces) => {
        if (stepPieces) {
          this.ordrePiecesMoLines = stepPieces.lignesOrdreReparationPieces || (stepPieces as any)?.lignesPieces || [];
          this.associerDatesSaisieAuxPieces();
          this.cdr.markForCheck();
        }
      }
    });

    // Sécurité : si aucune fiche atelier n'est chargée après 350ms, essayer de la charger avec orId
    setTimeout(() => {
      if (!this.ficheAtelier && orId) {
        this.fetchFicheAtelier(orId);
      }
    }, 350);
  }

  fetchFicheAtelier(faId: number): void {
    if (!faId) return;
    this.ficheAtelierService.getById(faId).pipe(catchError(() => of(null))).subscribe({
      next: (fa) => {
        if (fa) {
          this.ficheAtelier = fa;
          this.cdr.markForCheck();
        }
      }
    });
  }

  // ─── Getters pour les Travaux demandés (issus de l'OR & Fiche Atelier) ───

  get descriptionTravaux(): string {
    return this.stepReception?.descriptionTravaux ||
      this.ordreReparation?.descriptionTravaux ||
      this.ficheAtelier?.designationTravaux ||
      (this.ordreReparation?.ficheAtelier as any)?.designationTravaux ||
      (this.ordreReparation?.ficheAtelier as any)?.travauxDemandes ||
      (this.ficheAtelier as any)?.travauxDemandes ||
      (this.data as any)?.descriptionTravaux ||
      (this.data as any)?.designationTravaux ||
      '';
  }

  get travauxDemandesList(): { nom: string; verrouille?: boolean }[] {
    const list = this.stepReception?.lignesTravaux ||
      this.ordreReparation?.lignesTravaux ||
      (this.ordreReparation?.ficheAtelier as any)?.lignesTravaux ||
      (this.ficheAtelier as any)?.lignesTravaux ||
      (this.data as any)?.lignesTravaux ||
      (this.data as any)?.travauxDemandes;

    if (Array.isArray(list) && list.length > 0) {
      return list.map(item => typeof item === 'string' ? { nom: item } : item);
    }

    const desc = this.descriptionTravaux;
    if (desc && desc.includes('\n')) {
      return desc.split('\n')
        .map(s => s.trim())
        .filter(s => s.length > 0)
        .map(nom => ({ nom }));
    }

    if (desc && desc.trim().length > 0) {
      return [{ nom: desc.trim() }];
    }

    return [];
  }

  get hasSingleTravailMatchingDescription(): boolean {
    if (this.travauxDemandesList.length === 1 && this.descriptionTravaux) {
      return this.travauxDemandesList[0].nom.trim().toLowerCase() === this.descriptionTravaux.trim().toLowerCase();
    }
    return false;
  }

  get hasTravauxDemandes(): boolean {
    return this.travauxDemandesList.length > 0 || !!(this.descriptionTravaux && this.descriptionTravaux.trim());
  }

  // ─── Getters pour les Défauts constatés (issus de l'OR & Fiche Atelier) ───

  get defautsConstatesList(): any[] {
    const rawList = this.stepReception?.lignesDefauts ||
      this.ordreReparation?.lignesDefauts ||
      this.ficheAtelier?.lignesDefauts ||
      this.ficheAtelier?.defautsConstates ||
      (this.ordreReparation?.ficheAtelier as any)?.lignesDefauts ||
      (this.ficheAtelier as any)?.defautsConstates ||
      (this.data as any)?.lignesDefauts ||
      (this.data as any)?.defautsConstates;

    if (Array.isArray(rawList) && rawList.length > 0) {
      return rawList.filter((d: any) => {
        if (!d) return false;
        if (d.present === true || d.present === 'true') return true;
        if (d.present === false || d.present === 'false') return false;
        return !!(d.designation && d.designation.trim());
      });
    }
    return [];
  }

  get texteDefautsConstates(): string {
    return this.ficheAtelier?.nb ||
      this.stepReception?.listeDefauts ||
      this.ordreReparation?.listeDefauts ||
      this.stepDiagnostic?.listeDefauts ||
      (this.ordreReparation?.ficheAtelier as any)?.listeDefauts ||
      (this.ficheAtelier as any)?.listeDefauts ||
      (this.data as any)?.listeDefauts ||
      '';
  }

  get hasDefautsConstates(): boolean {
    return this.defautsConstatesList.length > 0 || !!(this.texteDefautsConstates && this.texteDefautsConstates.trim());
  }

  // ─── Getters pour l'État des lieux & Réception atelier ─────────────

  get lignesReceptionList(): any[] {
    const raw = this.stepReception?.lignesReception ||
      this.ordreReparation?.lignesReception ||
      this.ficheAtelier?.lignesReception ||
      this.ficheAtelier?.reception ||
      (this.ordreReparation?.ficheAtelier as any)?.lignesReception ||
      (this.data as any)?.lignesReception;
    return Array.isArray(raw) ? raw : [];
  }

  get hasFicheAtelierData(): boolean {
    return !!(this.ficheAtelier || this.lignesReceptionList.length > 0);
  }

  // ─── Getters pour les Remarques & Observations Diagnostic ─────────

  get remarquesDiagnosticList(): RemarqueDiagnostic[] {
    const list = this.stepDiagnostic?.diagnostic?.remarques ||
      this.ordreReparation?.diagnostic?.remarques ||
      this.diagnosticFromService?.remarques ||
      (this.data as any)?.remarquesDiagnostic;
    if (Array.isArray(list) && list.length > 0) {
      return list;
    }
    return [];
  }

  get pannesDetectees(): string {
    return this.stepDiagnostic?.diagnostic?.pannesDetectees ||
      this.ordreReparation?.diagnostic?.pannesDetectees ||
      this.diagnosticFromService?.pannesDetectees ||
      (this.data as any)?.pannesDetectees ||
      '';
  }

  get observationsDiagnostic(): string {
    return this.ordreReparation?.diagnostic?.observations ||
      this.diagnosticFromService?.observations ||
      (this.data as any)?.observationsDiagnostic ||
      '';
  }

  get recommandationsDiagnostic(): string {
    return this.ordreReparation?.diagnostic?.recommandations ||
      this.diagnosticFromService?.recommandations ||
      (this.data as any)?.recommandationsDiagnostic ||
      '';
  }

  get hasDiagnosticInfo(): boolean {
    return this.remarquesDiagnosticList.length > 0 ||
      !!(this.pannesDetectees && this.pannesDetectees.trim()) ||
      !!(this.observationsDiagnostic && this.observationsDiagnostic.trim()) ||
      !!(this.recommandationsDiagnostic && this.recommandationsDiagnostic.trim());
  }

  // ─── Getters pour les Documents du diagnostic ───────────────────

  get piecesJointesDiagnostic(): PieceJointeDiagnostic[] {
    const list = this.stepDiagnostic?.diagnostic?.piecesJointes ||
      this.ordreReparation?.diagnostic?.piecesJointes ||
      this.diagnosticFromService?.piecesJointes ||
      (this.data as any)?.piecesJointesDiagnostic;
    if (Array.isArray(list) && list.length > 0) {
      return list;
    }
    return [];
  }

  get hasDocsDiagnostic(): boolean {
    return this.piecesJointesDiagnostic.length > 0;
  }

  // ─── Visualiseur / Modal Document ───────────────────────────────

  isImageDoc(doc?: PieceJointeDiagnostic | null): boolean {
    return doc?.type === 'PHOTO' || /\.(png|jpe?g|webp|gif)(\?|$)/i.test(doc?.url || '');
  }

  openDocPreview(doc: PieceJointeDiagnostic): void {
    let url: URL;
    try {
      url = new URL(doc.url, window.location.origin);
    } catch {
      this.errorMessage = 'Adresse du document invalide.';
      this.cdr.markForCheck();
      return;
    }
    const apiOrigin = new URL(environment.apiUrl, window.location.origin).origin;
    const isApi = url.origin === apiOrigin;
    if ((!isApi && url.protocol !== 'https:') || !['http:', 'https:'].includes(url.protocol)) {
      this.errorMessage = 'Adresse du document invalide.';
      this.cdr.markForCheck();
      return;
    }
    const context = new HttpContext().set(PUBLIC_REQUEST, !isApi);
    const source$ = this.http.get(url.href, { responseType: 'blob', context });
    void this.pdfViewer.openFromObservable(source$, {
      title: doc.remarque || 'Document du diagnostic',
      fileName: url.pathname.split('/').pop() || (doc.type === 'PHOTO' ? 'photo.jpg' : 'document.pdf')
    }).catch(() => {
      this.errorMessage = 'Impossible d’ouvrir le document.';
      this.cdr.markForCheck();
    });
  }

  imprimer(): void {
    this.imprimerFiche();
  }

  get dateImpression(): Date {
    return new Date();
  }

  get orNumeroDisplay(): string {
    return this.data?.ordreReparationNumero ||
      this.ordreReparation?.numero ||
      (this.data?.ordreReparationId ? `OR #${this.data.ordreReparationId}` : '—');
  }

  // ─── Navigation et helpers existants ────────────────────────────

  continuerVersBonSortie(): void {
    if (this.hasPiecesManquantes) {
      this.showRuptureConfirmModal = true;
      this.cdr.markForCheck();
      return;
    }
    this.confirmerEtPasserAuBonSortie();
  }

  confirmerEtPasserAuBonSortie(): void {
    this.showRuptureConfirmModal = false;
    this.advancing = true;
    if (this.data?.statut === StatutOrdreTravail.RECAPITULATIF) {
      this.otService.updateStatut(this.otId, StatutOrdreTravail.BON_DE_SORTIE).subscribe({
        next: () => {
          this.advancing = false;
          this.router.navigate(['/app/ordres-travail', this.otId, 'bon-sortie']);
        },
        error: () => {
          this.advancing = false;
          this.router.navigate(['/app/ordres-travail', this.otId, 'bon-sortie']);
        }
      });
    } else {
      this.advancing = false;
      this.router.navigate(['/app/ordres-travail', this.otId, 'bon-sortie']);
    }
  }

  annulerRuptureModal(): void {
    this.showRuptureConfirmModal = false;
    this.cdr.markForCheck();
  }

  continuerVersApprovisionnement(): void {
    this.continuerVersBonSortie();
  }

  getClientNom(): string {
    if (!this.data) return 'Non renseigné';
    const c: any = this.data.client || (this.data as any).clientNom;
    if (!c) return (this.data as any).clientNom || 'Non renseigné';
    if (typeof c === 'string') return c !== 'undefined undefined' ? c : 'Non renseigné';
    if (c.clientNom && c.clientNom !== 'undefined undefined') return c.clientNom;
    if (c.fullName && c.fullName !== 'undefined undefined') return c.fullName;
    if (c.name && c.name !== 'undefined undefined') return c.name;

    const fn = (c.firstName || c.prenom || '').toString().trim();
    const ln = (c.lastName || c.nom || '').toString().trim();
    const full = `${fn} ${ln}`.trim();
    if (full && full !== 'undefined undefined' && full !== 'undefined') return full;

    return (this.data as any).clientNom || c.phone || c.email || 'Non renseigné';
  }

  getClientPhone(): string {
    if (!this.data) return 'Non renseigné';
    const c: any = this.data.client;
    return c?.phone || c?.telephone || (this.data as any).clientPhone || 'Non renseigné';
  }

  get piecesManquantes(): PieceApprovisionnementDto[] {
    return (this.data?.piecesManquantesProforma || []).filter(
      p => (p.quantiteManquante && p.quantiteManquante > 0) || p.isManquant
    );
  }

  get hasPiecesManquantes(): boolean {
    return this.piecesManquantes.length > 0;
  }

  get totalPiecesManquantes(): number {
    return this.piecesManquantes.reduce((sum, p) => sum + (p.quantiteManquante || 0), 0);
  }

  get totalMontantManquant(): number {
    return this.piecesManquantes.reduce(
      (sum, p) => sum + ((p.prixUnitaire || 0) * (p.quantiteManquante || 0)),
      0
    );
  }

  getPieceManquante(ligneId?: number): PieceApprovisionnementDto | undefined {
    if (!ligneId) return undefined;
    return this.piecesManquantes.find(p => p.ligneId === ligneId);
  }

  get lignesMainDoeuvreList(): any[] {
    return this.data?.proforma?.lignesMainDoeuvre || (this.data?.proforma as any)?.lignesMainDoeuvres || [];
  }

  ordrePiecesMoLines: any[] = [];

  getPieceDateHeureSaisie(ligne: any): string {
    if (ligne?.dateHeureSaisie) return ligne.dateHeureSaisie;

    const des = (ligne?.nom || ligne?.designationPiece || ligne?.designationPds || '').trim().toLowerCase();
    const qte = Number(ligne?.quantite || 0);
    const prix = Number(ligne?.prix || 0);

    if (this.ordrePiecesMoLines && this.ordrePiecesMoLines.length > 0) {
      const isCustom = !!(ligne?.isCustom || ligne?.type === 'PDS');
      if (isCustom) {
        const found = this.ordrePiecesMoLines.find((ol: any) =>
          ol.isCustom &&
          (ol.designationPds || '').trim().toLowerCase() === des &&
          Math.round(Number(ol.prix || 0)) === Math.round(prix) &&
          Number(ol.quantite || 0) === qte &&
          ol.dateHeureSaisie
        ) || this.ordrePiecesMoLines.find((ol: any) =>
          ol.isCustom &&
          (ol.designationPds || '').trim().toLowerCase() === des &&
          ol.dateHeureSaisie
        );
        if (found?.dateHeureSaisie) {
          ligne.dateHeureSaisie = found.dateHeureSaisie;
          return found.dateHeureSaisie;
        }
      } else {
        const pieceId = ligne?.pieceId ?? ligne?.piece?.id;
        if (pieceId) {
          const found = this.ordrePiecesMoLines.find((ol: any) =>
            !ol.isCustom && (ol.pieceId ?? ol.piece?.id) === pieceId && ol.dateHeureSaisie
          );
          if (found?.dateHeureSaisie) {
            ligne.dateHeureSaisie = found.dateHeureSaisie;
            return found.dateHeureSaisie;
          }
        }
      }
    }

    const fallback = (this.data as any)?.createdAt || (this.data as any)?.proforma?.dateCreation || (this.ordreReparation as any)?.createdAt || new Date().toISOString();
    ligne.dateHeureSaisie = fallback;
    return fallback;
  }

  associerDatesSaisieAuxPieces(): void {
    const pieces = this.data?.proforma?.lignesPieces;
    if (!pieces || pieces.length === 0) return;

    const usedOrdrePieceIds = new Set<number>();
    const fallbackDate = (this.data as any)?.createdAt || (this.data as any)?.proforma?.dateCreation || (this.ordreReparation as any)?.createdAt || new Date().toISOString();

    for (const ligne of pieces) {
      if (ligne.dateHeureSaisie) {
        continue;
      }

      const isCustom = !!(ligne.isCustom || ligne.type === 'PDS');
      const des = (ligne.nom || (ligne as any).designationPiece || (ligne as any).designationPds || '').trim().toLowerCase();
      const qte = Number(ligne.quantite || 0);
      const prix = Number(ligne.prix || 0);

      let matchedOrdreLine: any = null;
      if (this.ordrePiecesMoLines && this.ordrePiecesMoLines.length > 0) {
        if (isCustom) {
          matchedOrdreLine = this.ordrePiecesMoLines.find((ol: any) =>
            !usedOrdrePieceIds.has(ol.id) &&
            ol.isCustom &&
            (ol.designationPds || '').trim().toLowerCase() === des &&
            Math.round(Number(ol.prix || 0)) === Math.round(prix) &&
            Number(ol.quantite || 0) === qte
          );
          if (!matchedOrdreLine) {
            matchedOrdreLine = this.ordrePiecesMoLines.find((ol: any) =>
              !usedOrdrePieceIds.has(ol.id) &&
              ol.isCustom &&
              (ol.designationPds || '').trim().toLowerCase() === des &&
              Number(ol.quantite || 0) === qte
            );
          }
          if (!matchedOrdreLine) {
            matchedOrdreLine = this.ordrePiecesMoLines.find((ol: any) =>
              !usedOrdrePieceIds.has(ol.id) &&
              ol.isCustom &&
              (ol.designationPds || '').trim().toLowerCase() === des
            );
          }
        } else {
          const pieceId = (ligne as any).pieceId ?? (ligne as any).piece?.id;
          if (pieceId) {
            matchedOrdreLine = this.ordrePiecesMoLines.find((ol: any) =>
              !usedOrdrePieceIds.has(ol.id) && (ol.pieceId ?? ol.piece?.id) === pieceId
            );
          }
        }
      }

      if (matchedOrdreLine && matchedOrdreLine.id != null) {
        usedOrdrePieceIds.add(matchedOrdreLine.id);
      }

      ligne.dateHeureSaisie = matchedOrdreLine?.dateHeureSaisie || fallbackDate;
    }
  }

  // ─── Gestion des Techniciens Affectés (OT Step 1) ─────────────────

  chargerTechniciensAffectes(): void {
    this.otService.getStepAssignation(this.otId).subscribe({
      next: (res) => {
        this.techniciensAffectes = res.techniciens || [];
        this.selectedTechnicienIds = this.techniciensAffectes.map(t => t.id);
        this.cdr.markForCheck();
      },
      error: () => {
        this.otService.getSummary(this.otId).subscribe({
          next: (summary) => {
            this.techniciensAffectes = (summary as any).techniciens || [];
            this.selectedTechnicienIds = this.techniciensAffectes.map(t => t.id);
            this.cdr.markForCheck();
          }
        });
      }
    });
  }

  chargerTousLesTechniciens(): void {
    this.technicienService.getAll({ size: 100 }).subscribe({
      next: (res) => {
        this.allTechniciens = extractContent<Technicien>(res as any);
        this.cdr.markForCheck();
      }
    });
  }

  ouvrirModalAssignation(): void {
    this.selectedTechnicienIds = (this.techniciensAffectes || []).map(t => t.id);
    this.technicienSearchTerm = '';
    this.technicienFiltreSpecialite = '';
    this.showAssignModal = true;
    this.cdr.markForCheck();
  }

  fermerModalAssignation(): void {
    this.showAssignModal = false;
    this.cdr.markForCheck();
  }

  toggleTechnicienSelection(id: number): void {
    if (this.selectedTechnicienIds.includes(id)) {
      this.selectedTechnicienIds = this.selectedTechnicienIds.filter(x => x !== id);
    } else {
      this.selectedTechnicienIds = [...this.selectedTechnicienIds, id];
    }
    this.cdr.markForCheck();
  }

  isTechnicienSelected(id: number): boolean {
    return this.selectedTechnicienIds.includes(id);
  }

  get filteredTechniciens(): Technicien[] {
    return this.allTechniciens.filter(t => {
      const matchSpecialite = !this.technicienFiltreSpecialite || t.specialiteCode === this.technicienFiltreSpecialite || t.specialite === this.technicienFiltreSpecialite;
      const term = (this.technicienSearchTerm || '').trim().toLowerCase();
      if (!term) return matchSpecialite;
      const fullName = `${t.firstName || ''} ${t.lastName || ''} ${t.username || ''} ${t.matricule || ''}`.toLowerCase();
      return matchSpecialite && fullName.includes(term);
    });
  }

  getSpecialiteLabel(code?: string | null): string {
    if (!code) return 'Général';
    const found = SPECIALITES_TECHNICIEN.find(s => s.value === code);
    return found ? found.label : code;
  }

  get techniciensNomsDisplay(): string {
    if (!this.techniciensAffectes || this.techniciensAffectes.length === 0) {
      return 'Non assigné';
    }
    return this.techniciensAffectes
      .map(t => t.nom || `${t.firstName || ''} ${t.lastName || ''}`.trim() || 'Technicien')
      .filter(Boolean)
      .join(', ');
  }

  sauvegarderAffectationTechniciens(): void {
    this.savingTechniciens = true;
    this.otService.assignTechniciens(this.otId, this.selectedTechnicienIds).subscribe({
      next: () => {
        this.savingTechniciens = false;
        this.techniciensAffectes = this.allTechniciens
          .filter(t => this.selectedTechnicienIds.includes(t.id))
          .map(t => ({
            id: t.id,
            matricule: t.matricule,
            nom: `${t.firstName || ''} ${t.lastName || ''}`.trim() || t.username,
            firstName: t.firstName,
            lastName: t.lastName,
            telephone: t.phone,
            specialite: t.specialite || (t.specialiteCode ? this.getSpecialiteLabel(t.specialiteCode) : undefined)
          }));
        this.showAssignModal = false;
        this.successMessage = 'Affectation des techniciens enregistrée avec succès !';
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.savingTechniciens = false;
        this.errorMessage = err.error?.message || 'Erreur lors de l\'affectation des techniciens.';
        this.cdr.markForCheck();
      }
    });
  }

  // ─── Téléchargement & Impression de la Fiche de Travail (PDF) ─────

  imprimerFiche(): void {
    if (this.fichePdfEnCours || !this.data) return;
    this.fichePdfEnCours = true;
    const otNumero = this.data?.numero || `OT-${this.otId}`;
    const enteteSuffix = this.downloadLayoutKey === 'AVEC_ENTETE' ? 'avec-entete' : 'sans-entete';
    const prixSuffix = this.downloadPrixMode === 'AVEC_PRIX' ? 'avec-prix' : 'sans-prix';
    const source$ = this.otService.getFicheRecapitulativePdf(this.otId, this.downloadLayoutKey, this.downloadPrixMode);
    void this.pdfViewer.openFromObservable(source$, {
      title: `Fiche récapitulative OT ${otNumero}`,
      fileName: `Fiche_OT_${otNumero}_${enteteSuffix}_${prixSuffix}.pdf`
    }).catch(() => {
      this.errorMessage = 'Impossible de visualiser la fiche récapitulative.';
    }).finally(() => {
      this.fichePdfEnCours = false;
      this.cdr.markForCheck();
    });
  }
}
