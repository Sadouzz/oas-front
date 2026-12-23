import { SkeletonComponent } from '../../../../../shared/components/skeleton/skeleton.component';
import { AuthService } from '../../../../../core/services/auth.service';
import { Component, inject, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, of, Subject } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, switchMap, takeUntil } from 'rxjs/operators';
import { OrdreReparationService } from '../../../ordre-reparation.service';
import { ProformaService } from '../../../../proforma/proforma.service';
import { PieceDetacheeService } from '../../../../pieces-detachees/piece-detachee.service';
import { MainDoeuvreService } from '../../../../main-doeuvre/main-doeuvre.service';
import { AlertComponent } from '../../../../../shared/components/alert/alert.component';
import { MediaUploaderComponent } from '../../../../../shared/components/media-uploader/media-uploader.component';
import { SearchableSelectComponent } from '../../../../../shared/components/searchable-select/searchable-select.component';
import {
  OrdreReparation,
  PieceDetache,
  MainDoeuvreModel,
  PieceJointeDiagnostic,
  TypePieceJointeDiagnostic,
  CloudinaryUploadResult,
  StatutOrdre,
  StepPiecesMoDto,
  extractContent,
  getEtapeFromStatut
} from '../../../../../shared/models';
import { StepPiecesMoResponseDto } from '../../../models/responses';

export interface LignePiece {
  id?: number;
  dateHeureSaisie?: string | null;
  isCustom?: boolean;
  piece?: PieceDetache;
  pieceIdTemp?: number;
  designationPds?: string;
  prixTotal?: number;
  prixUnitaire?: number;
  tauxRemise?: number;
  quantite: number;
  stockDisponible?: number;
  manquant: number;
  aSortirMagasin?: number;
  stockAtelier?: number;
}

export interface LigneMO {
  id?: number;
  dateHeureSaisie?: string | null;
  mo: MainDoeuvreModel;
  quantite: number;
  prixUnitaire?: number;
  tauxRemise?: number;
}

@Component({
  selector: 'app-step-pieces-mo',
  standalone: true,
  imports: [SkeletonComponent, CommonModule, FormsModule, AlertComponent, MediaUploaderComponent, SearchableSelectComponent],
  templateUrl: './step-pieces-mo.component.html'
})
export class StepPiecesMoComponent implements OnInit, OnDestroy {
  readonly permissionAuth = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private ordreService = inject(OrdreReparationService);
  private proformaService = inject(ProformaService);
  private pieceService = inject(PieceDetacheeService);
  private moService = inject(MainDoeuvreService);
  cdr = inject(ChangeDetectorRef);

  private destroy$ = new Subject<void>();
  private searchPdp$ = new Subject<string>();
  private searchPdg$ = new Subject<string>();
  private searchMo$ = new Subject<string>();

  ordreId!: number;
  loadedOrdre: StepPiecesMoResponseDto | null = null;
  proformaStatut: string | null = null;

  get isReadOnly(): boolean {
    return this.loadedOrdre?.hasOrdreTravail === true;
  }

  loading = true;
  saving = false;
  errorMessage = '';
  successMessage = '';

  allPieces: PieceDetache[] = [];
  allMO: MainDoeuvreModel[] = [];

  piecesPdpList: PieceDetache[] = [];
  piecesPdgList: PieceDetache[] = [];
  moList: MainDoeuvreModel[] = [];

  lignesPieces: LignePiece[] = [];
  lignesMO: LigneMO[] = [];
  piecesJointesDiagnostic: PieceJointeDiagnostic[] = [];

  piecePdpAjouter: number | null = null;
  qteAjouterPdp = 1;
  prixAjouterPdp: number | null = null;

  piecePdgAjouter: number | null = null;
  qteAjouterPdg = 1;
  prixTotalAjouterPdg: number | null = null;
  private selectedPiecePdgUnitPrice = 0;

  get selectedPiecePdp(): PieceDetache | undefined {
    const id = Number(this.piecePdpAjouter);
    return this.piecesPdpList.find(piece => piece.id === id) ?? this.allPieces.find(piece => piece.id === id);
  }

  get selectedPiecePdg(): PieceDetache | undefined {
    const id = Number(this.piecePdgAjouter);
    return this.piecesPdgList.find(piece => piece.id === id) ?? this.allPieces.find(piece => piece.id === id);
  }

  moAjouter: number | null = null;
  get selectedMO(): MainDoeuvreModel | undefined {
    const id = Number(this.moAjouter);
    return this.moList.find(mo => mo.id === id) ?? this.allMO.find(mo => mo.id === id);
  }
  qteAjouterMO = 1;
  prixAjouterMO: number | null = null;

  pieceCustomDesignation = '';
  pieceCustomPrixTotal: number | null = null;
  pieceCustomQuantite = 1;

  get piecesPdp(): PieceDetache[] {
    return this.piecesPdpList;
  }

  get piecesPdg(): PieceDetache[] {
    return this.piecesPdgList;
  }

  get lignesPiecesPdp(): LignePiece[] {
    return this.lignesPieces.filter(l => !l.isCustom && l.piece?.type === 'PDP');
  }

  get lignesPiecesPdg(): LignePiece[] {
    return this.lignesPieces.filter(l => !l.isCustom && l.piece?.type === 'PDG');
  }

  get lignesPiecesPds(): LignePiece[] {
    return this.lignesPieces.filter(l => !!l.isCustom);
  }

  get totalPieces(): number {
    return this.lignesPieces.reduce((sum, l) => {
      let montantBrut: number;
      if (l.isCustom || l.piece?.type === 'PDG') {
        const tot = l.piece?.type === 'PDG' && l.piece.prixUnitaire != null
          ? Number(l.piece.prixUnitaire) * (l.quantite || 0)
          : l.prixTotal != null && l.prixTotal >= 0
          ? Number(l.prixTotal)
          : ((l.prixUnitaire || 0) * (l.quantite || 0));
        montantBrut = tot;
      } else {
        const price = l.prixUnitaire != null ? l.prixUnitaire : (l.piece?.prixUnitaire ?? 0);
        montantBrut = price * (l.quantite || 0);
      }
      return sum + montantBrut * (1 - Math.max(0, Math.min(100, Number(l.tauxRemise) || 0)) / 100);
    }, 0);
  }

  get totalMO(): number {
    return this.lignesMO.reduce((sum, l) => {
      const price = l.prixUnitaire != null ? l.prixUnitaire : (l.mo?.prix ?? 0);
      return sum + price * (l.quantite || 0) * (1 - Math.max(0, Math.min(100, Number(l.tauxRemise) || 0)) / 100);
    }, 0);
  }

  get tauxRemiseClient(): number {
    return Math.max(0, Math.min(100, Number(this.loadedOrdre?.tauxRemiseClient) || 0));
  }

  get montantRemiseClient(): number {
    return this.totalPieces * this.tauxRemiseClient / 100;
  }

  get totalGeneral(): number {
    return this.totalPieces - this.montantRemiseClient + this.totalMO;
  }

  get hasRuptureStock(): boolean {
    return this.lignesPieces.some(l => !l.isCustom && l.manquant > 0);
  }

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id') || this.route.parent?.snapshot.paramMap.get('id');
    if (!idParam) {
      this.router.navigate(['/app/ordres-reparation']);
      return;
    }
    this.ordreId = +idParam;

    this.initSearchStreams();
    this.loadPiecesJointesDiagnostic();
    this.loadData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadPiecesJointesDiagnostic(): void {
    this.ordreService.getPiecesJointesDiagnostic(this.ordreId).subscribe({
      next: pieces => {
        this.piecesJointesDiagnostic = pieces ?? [];
        this.cdr.markForCheck();
      },
      error: err => {
        this.errorMessage = err.error?.message || 'Impossible de charger les documents du diagnostic.';
        this.cdr.markForCheck();
      }
    });
  }

  onPieceJointeDiagnosticUploaded(upload: CloudinaryUploadResult): void {
    if (this.isReadOnly) return;
    const type: TypePieceJointeDiagnostic = upload.resourceType === 'raw' || upload.format?.toLowerCase() === 'pdf'
      ? 'PDF'
      : 'PHOTO';
    this.ordreService.addPieceJointeDiagnostic(this.ordreId, {
      url: upload.secureUrl,
      type,
      remarque: upload.publicId || null
    }).subscribe({
      next: piece => {
        this.piecesJointesDiagnostic = [piece, ...this.piecesJointesDiagnostic];
        this.errorMessage = '';
        this.successMessage = 'Document ajouté au diagnostic.';
        this.cdr.markForCheck();
      },
      error: err => {
        this.errorMessage = err.error?.message || 'Impossible d’enregistrer le document du diagnostic.';
        this.cdr.markForCheck();
      }
    });
  }

  deletePieceJointeDiagnostic(id: number): void {
    if (this.isReadOnly) return;
    this.ordreService.deletePieceJointeDiagnostic(this.ordreId, id).subscribe({
      next: () => {
        this.piecesJointesDiagnostic = this.piecesJointesDiagnostic.filter(piece => piece.id !== id);
        this.errorMessage = '';
        this.successMessage = 'Document supprimé du diagnostic.';
        this.cdr.markForCheck();
      },
      error: err => {
        this.errorMessage = err.error?.message || 'Impossible de supprimer le document du diagnostic.';
        this.cdr.markForCheck();
      }
    });
  }

  private initSearchStreams(): void {
    this.searchPdp$.pipe(
      debounceTime(250),
      distinctUntilChanged(),
      switchMap(term => {
        const kw = (term || '').trim();
        return this.pieceService.getAll({ keyword: kw, size: 10, type: 'PDP' } as any).pipe(
          catchError(() => of([]))
        );
      }),
      takeUntil(this.destroy$)
    ).subscribe(res => {
      const items = extractContent<PieceDetache>(res as any).filter(p => p.statut === 'ACTIF' && p.type === 'PDP');
      this.piecesPdpList = items;
      this.mergePiecesIntoCache(items);
      this.cdr.markForCheck();
    });

    this.searchPdg$.pipe(
      debounceTime(250),
      distinctUntilChanged(),
      switchMap(term => {
        const kw = (term || '').trim();
        return this.pieceService.getAll({ keyword: kw, size: 10, type: 'PDG' } as any).pipe(
          catchError(() => of([]))
        );
      }),
      takeUntil(this.destroy$)
    ).subscribe(res => {
      const items = extractContent<PieceDetache>(res as any).filter(p => p.statut === 'ACTIF' && p.type === 'PDG');
      this.piecesPdgList = items;
      this.mergePiecesIntoCache(items);
      this.cdr.markForCheck();
    });

    this.searchMo$.pipe(
      debounceTime(250),
      distinctUntilChanged(),
      switchMap(term => {
        const kw = (term || '').trim();
        return this.moService.getAll({ keyword: kw, size: 10 }).pipe(
          catchError(() => of([]))
        );
      }),
      takeUntil(this.destroy$)
    ).subscribe(res => {
      const items = extractContent<MainDoeuvreModel>(res as any).filter(m => !m.isArchived);
      this.moList = items;
      this.mergeMoIntoCache(items);
      this.cdr.markForCheck();
    });
  }

  onSearchPdp(term: string): void {
    this.searchPdp$.next(term);
  }

  onSearchPdg(term: string): void {
    this.searchPdg$.next(term);
  }

  onSearchMo(term: string): void {
    this.searchMo$.next(term);
  }

  private mergePiecesIntoCache(pieces: PieceDetache[]): void {
    for (const p of pieces) {
      if (!this.allPieces.some(existing => existing.id === p.id)) {
        this.allPieces.push(p);
      }
    }
  }

  private mergeMoIntoCache(mos: MainDoeuvreModel[]): void {
    for (const m of mos) {
      if (!this.allMO.some(existing => existing.id === m.id)) {
        this.allMO.push(m);
      }
    }
  }

  loadData(): void {
    this.loading = true;
    forkJoin({
      pieces: this.pieceService.getAll({ size: 10 }),
      mo: this.moService.getAll({ size: 10 }),
      ordre: this.ordreService.getStepPiecesMo(this.ordreId),
      proforma: this.proformaService.getByOrdreReparationId(this.ordreId).pipe(
        catchError(() => of(null))
      )
    }).subscribe({
      next: ({ pieces, mo, ordre, proforma }) => {
        // Catalogue : uniquement PDP et PDG (exclure PDS)
        this.allPieces = extractContent<PieceDetache>(pieces as any).filter(p => p.statut === 'ACTIF' && p.type !== 'PDS');
        this.allMO = extractContent<MainDoeuvreModel>(mo as any).filter(m => !m.isArchived);
        this.piecesPdpList = this.allPieces.filter(p => p.type === 'PDP');
        this.piecesPdgList = this.allPieces.filter(p => p.type === 'PDG');
        this.moList = this.allMO;
        this.loadedOrdre = ordre;
        this.proformaStatut = proforma?.statut || null;

        const hasProformaLines = proforma && (
          (proforma.lignesPieces && proforma.lignesPieces.length > 0) ||
          (proforma.lignesMainDoeuvres && proforma.lignesMainDoeuvres.length > 0) ||
          ((proforma as any).pieces && (proforma as any).pieces.length > 0) ||
          ((proforma as any).mainsDoeuvre && (proforma as any).mainsDoeuvre.length > 0)
        );

        if (hasProformaLines) {
          // ══════════════════════════════════════════════════════════════════════
          // CAS 1 : LE PROFORMA EXISTE DÉJÀ -> CHARGER DEPUIS LE PROFORMA
          // ══════════════════════════════════════════════════════════════════════
          const piecesMap = new Map<string, any>();
          const proformaPieces: any[] = proforma.lignesPieces || (proforma as any).pieces || [];
          const ordrePieces: any[] = ordre?.lignesOrdreReparationPieces || (ordre as any)?.lignesPieces || [];
          const usedOrdrePieceIds = new Set<number>();

          for (const [index, l] of proformaPieces.entries()) {
            const pieceId = l.pieceId ?? l.piece?.id ?? null;
            const isCustom = !!(l.isCustom || l.custom || !pieceId || l.designationPds);
            const isPdgKey = !isCustom && (l.type === 'PDG' || l.piece?.type === 'PDG');
            const des = l.designationPds || l.designationPiece || l.piece?.designation || (isCustom ? 'Pièce à saisir' : 'Pièce détachée');
            const key = l.id != null ? `line_${l.id}` : isPdgKey ? `pdg_${index}` : isCustom
              ? `custom_${index}_${des.trim().toLowerCase()}`
              : `cat_${pieceId}`;

            const catalogPiece = !isCustom && pieceId
              ? this.allPieces.find(p => p.id === Number(pieceId))
              : null;
            const resolvedPiece = catalogPiece || l.piece;

            let unitPrice = 0;
            if (!isCustom && resolvedPiece?.prixUnitaire != null) {
              unitPrice = Number(resolvedPiece.prixUnitaire);
            } else if ((isCustom || resolvedPiece?.type === 'PDG') && l.prix != null && Number(l.prix) >= 0) {
              unitPrice = Number(l.prix);
            } else if ((isCustom || resolvedPiece?.type === 'PDG') && l.prixUnitaire != null && Number(l.prixUnitaire) >= 0) {
              unitPrice = Number(l.prixUnitaire);
            } else if ((isCustom || resolvedPiece?.type === 'PDG') && l.montantTotal != null && l.quantite) {
              unitPrice = Number(l.montantTotal) / Number(l.quantite);
            }

            const qte = Number(l.quantite ?? l.qte ?? 1) || 1;
            const isPdg = !isCustom && resolvedPiece?.type === 'PDG';
            const totalItem = (isCustom || isPdg)
              ? (isPdg && resolvedPiece?.prixUnitaire != null ? unitPrice * qte : (l.montantTotal != null ? Number(l.montantTotal) : unitPrice * qte))
              : undefined;

            let matchingOrdreLine = ordrePieces.find((ol: any) =>
              ol.id != null && l.ordreReparationPieceId != null && Number(ol.id) === Number(l.ordreReparationPieceId)
            );
            if (!matchingOrdreLine && isCustom) {
              matchingOrdreLine = ordrePieces.find((ol: any) =>
                !usedOrdrePieceIds.has(ol.id) &&
                ol.isCustom &&
                (ol.designationPds || '').trim().toLowerCase() === des.trim().toLowerCase() &&
                Math.round(Number(ol.prix || 0)) === Math.round(unitPrice) &&
                Number(ol.quantite || 0) === qte
              );
              if (!matchingOrdreLine) {
                matchingOrdreLine = ordrePieces.find((ol: any) =>
                  !usedOrdrePieceIds.has(ol.id) &&
                  ol.isCustom &&
                  (ol.designationPds || '').trim().toLowerCase() === des.trim().toLowerCase() &&
                  Number(ol.quantite || 0) === qte
                );
              }
              if (!matchingOrdreLine) {
                matchingOrdreLine = ordrePieces.find((ol: any) =>
                  !usedOrdrePieceIds.has(ol.id) &&
                  ol.isCustom &&
                  (ol.designationPds || '').trim().toLowerCase() === des.trim().toLowerCase()
                );
              }
            } else if (!matchingOrdreLine && pieceId != null) {
              matchingOrdreLine = ordrePieces.find((ol: any) =>
                !usedOrdrePieceIds.has(ol.id) && (ol.pieceId ?? ol.piece?.id) === pieceId
              );
            }
            if (matchingOrdreLine && matchingOrdreLine.id != null) {
              usedOrdrePieceIds.add(matchingOrdreLine.id);
            }

            const dateSaisie = l.dateHeureSaisie || matchingOrdreLine?.dateHeureSaisie || (ordre as any)?.createdAt || (ordre as any)?.dateCreation || new Date().toISOString();

            if (piecesMap.has(key)) {
              const item = piecesMap.get(key);
              item.quantite += qte;
              if ((item.prixUnitaire == null || item.prixUnitaire === 0) && unitPrice > 0) {
                item.prixUnitaire = unitPrice;
              }
              if (item.isCustom || item.piece?.type === 'PDG') {
                item.prixTotal = (item.prixTotal || 0) + (totalItem || 0);
                item.prixUnitaire = item.quantite > 0 ? Math.round(item.prixTotal / item.quantite) : unitPrice;
              }
            } else {
              piecesMap.set(key, {
                id: l.id ?? matchingOrdreLine?.id,
                dateHeureSaisie: dateSaisie,
                piece: resolvedPiece,
                pieceIdTemp: isCustom ? null : (pieceId ? Number(pieceId) : null),
                quantite: qte,
                isCustom,
                designationPds: des,
                prixUnitaire: unitPrice,
                tauxRemise: Number(l.tauxRemise) || 0,
                prixTotal: totalItem,
                stockDisponible: isCustom ? 0 : ((resolvedPiece?.stockMagasin ?? 0) + (resolvedPiece?.stockAtelier ?? 0)),
                manquant: 0,
                aSortirMagasin: 0
              });
            }
          }

          this.lignesPieces = Array.from(piecesMap.values()).map(lp => {
            if (!lp.isCustom && lp.piece) {
              lp.manquant = Math.max(0, lp.quantite - (lp.piece?.stockMagasin ?? 0));
              lp.aSortirMagasin = lp.manquant > 0 ? 0 : 1;
            }
            return lp;
          });

          // MO depuis le Proforma
          const moMap = new Map<number | string, any>();
          const proformaMo: any[] = proforma.lignesMainDoeuvres || (proforma as any).lignesMainDoeuvre || (proforma as any).mainsDoeuvre || [];
          const ordreMoList: any[] = ordre?.lignesOrdreReparationMainDoeuvres || (ordre as any)?.lignesMainDoeuvres || [];
          const usedOrdreMoIds = new Set<number>();

          for (const [index, l] of proformaMo.entries()) {
            const moId = l.mainDoeuvreId ?? l.mainDoeuvre?.id ?? null;
            let catalogMO = null;
            if (moId) {
              catalogMO = this.allMO.find(m => m.id === Number(moId));
            } else if (l.descriptionMainDoeuvre || l.description) {
              const desc = l.descriptionMainDoeuvre || l.description;
              catalogMO = this.allMO.find(m => m.description === desc);
            }

            const resolvedMO = catalogMO || l.mainDoeuvre || {
              id: moId || Date.now(),
              description: l.descriptionMainDoeuvre || l.description || 'Prestation main-d’œuvre',
              prix: l.tarifHoraire ?? l.prix
            };
            const mapKey = l.id != null ? `line_${l.id}` : resolvedMO.id || (l.descriptionMainDoeuvre || l.description || `mo_${index}`);

            let unitPrice = 0;
            if (l.tarifHoraire != null && Number(l.tarifHoraire) >= 0) {
              unitPrice = Number(l.tarifHoraire);
            } else if (l.prix != null && Number(l.prix) >= 0) {
              unitPrice = Number(l.prix);
            } else if (l.prixUnitaire != null && Number(l.prixUnitaire) >= 0) {
              unitPrice = Number(l.prixUnitaire);
            } else if (l.montantTotal != null && (l.nbreHeure || l.heures)) {
              unitPrice = Number(l.montantTotal) / Number(l.nbreHeure || l.heures);
            } else if (resolvedMO?.prix != null) {
              unitPrice = Number(resolvedMO.prix);
            }

            const qte = Number(l.nbreHeure ?? l.heures ?? l.quantite ?? 1) || 1;

            let matchingOrdreMo = ordreMoList.find((om: any) =>
              om.id != null && l.id != null && Number(om.id) === Number(l.id)
            );
            if (!matchingOrdreMo && moId != null) {
              matchingOrdreMo = ordreMoList.find((om: any) =>
                !usedOrdreMoIds.has(om.id) && om.mainDoeuvreId && Number(om.mainDoeuvreId) === Number(moId)
              );
            }
            if (matchingOrdreMo && matchingOrdreMo.id != null) {
              usedOrdreMoIds.add(matchingOrdreMo.id);
            }
            const dateSaisie = l.dateHeureSaisie || matchingOrdreMo?.dateHeureSaisie || (ordre as any)?.createdAt || (ordre as any)?.dateCreation || new Date().toISOString();

            if (moMap.has(mapKey)) {
              const item = moMap.get(mapKey);
              item.quantite += qte;
              if ((item.prixUnitaire == null || item.prixUnitaire === 0) && unitPrice > 0) {
                item.prixUnitaire = unitPrice;
              }
            } else {
              moMap.set(mapKey, {
                id: l.id,
                dateHeureSaisie: dateSaisie,
                mo: resolvedMO,
                quantite: qte,
                prixUnitaire: unitPrice,
                tauxRemise: Number(l.tauxRemise) || 0
              });
            }
          }

          this.lignesMO = Array.from(moMap.values());
        } else {
          // ══════════════════════════════════════════════════════════════════════
          // CAS 2 : PAS ENCORE DE PROFORMA -> CHARGER DEPUIS LE DIAGNOSTIC/ORDRE
          // ══════════════════════════════════════════════════════════════════════
          const piecesMap = new Map<string, any>();
          const fetchedPieces = ordre.lignesOrdreReparationPieces || (ordre as any).lignesPieces || [];
          for (const [index, l] of fetchedPieces.entries()) {
            const pieceId = l.piece?.id ?? (l as any).pieceId;
            const isPdgKey = !l.isCustom && (l.piece?.type === 'PDG' || l.type === 'PDG');
            const des = l.designationPds || l.designationPiece || l.piece?.designation || (l.isCustom ? 'Pièce à saisir' : 'Pièce détachée');
            const key = l.id != null ? `line_${l.id}` : isPdgKey ? `pdg_${index}` : l.isCustom
              ? `custom_${index}_${des.trim().toLowerCase()}`
              : `cat_${pieceId}`;

            const catalogPiece = !l.isCustom && pieceId
              ? this.allPieces.find(p => p.id === pieceId)
              : null;
            const resolvedPiece = catalogPiece || l.piece;

            let unitPrice = 0;
            if (!l.isCustom && resolvedPiece?.prixUnitaire != null) {
              unitPrice = Number(resolvedPiece.prixUnitaire);
            } else if (l.isCustom && l.prix != null && Number(l.prix) >= 0) {
              unitPrice = Number(l.prix);
            } else if (resolvedPiece?.type === 'PDG' && l.prix != null && Number(l.prix) >= 0) {
              unitPrice = Number(l.prix);
            }

            const qte = l.quantite || 1;
            const isPdg = !l.isCustom && resolvedPiece?.type === 'PDG';
            const totalItem = (l.isCustom || isPdg) ? (unitPrice * qte) : undefined;
            const dateSaisie = l.dateHeureSaisie || ordre?.createdAt || new Date().toISOString();

            if (piecesMap.has(key)) {
              const item = piecesMap.get(key);
              item.quantite += qte;
              if ((item.prixUnitaire == null || item.prixUnitaire === 0) && unitPrice > 0) {
                item.prixUnitaire = unitPrice;
              }
              if (item.isCustom || item.piece?.type === 'PDG') {
                item.prixTotal = (item.prixTotal || 0) + (totalItem || 0);
                item.prixUnitaire = item.quantite > 0 ? Math.round(item.prixTotal / item.quantite) : unitPrice;
              }
            } else {
              piecesMap.set(key, {
                id: l.id,
                dateHeureSaisie: dateSaisie,
                piece: resolvedPiece,
                pieceIdTemp: pieceId,
                quantite: qte,
                isCustom: !!l.isCustom,
                designationPds: des,
                prixUnitaire: unitPrice,
                tauxRemise: Number(l.tauxRemise) || 0,
                prixTotal: totalItem,
                stockDisponible: l.isCustom ? 0 : ((resolvedPiece?.stockMagasin ?? 0) + (resolvedPiece?.stockAtelier ?? 0)),
                manquant: 0,
                aSortirMagasin: 0
              });
            }
          }

          this.lignesPieces = Array.from(piecesMap.values()).map(lp => {
            if (!lp.isCustom && lp.piece) {
              lp.manquant = Math.max(0, lp.quantite - (lp.piece?.stockMagasin ?? 0));
              lp.aSortirMagasin = lp.manquant > 0 ? 0 : 1;
            }
            return lp;
          });

          // Cumuler les MO de l'ordre
          const moMap = new Map<number, any>();
          const fetchedMo = ordre.lignesOrdreReparationMainDoeuvres || (ordre as any).lignesMainDoeuvres || [];
          for (const l of fetchedMo) {
            let catalogMO = null;
            
            if (l.mainDoeuvre?.id) {
              catalogMO = this.allMO.find(m => m.id === l.mainDoeuvre.id);
            } else if ((l as any).mainDoeuvreId) {
              catalogMO = this.allMO.find(m => m.id === (l as any).mainDoeuvreId);
            } else if (l.description) {
              catalogMO = this.allMO.find(m => m.description === l.description);
            }

            const resolvedMO = catalogMO || l.mainDoeuvre || { id: l.id || Date.now(), description: l.description, prix: l.prix };
            const moId = resolvedMO.id;
            const moKey = l.id != null ? `line_${l.id}` : moId;

            if (!moId && l.id == null) continue;

            let unitPrice = 0;
            if (l.prix != null && Number(l.prix) > 0) {
              unitPrice = Number(l.prix);
            } else if (resolvedMO?.prix != null && Number(resolvedMO.prix) > 0) {
              unitPrice = Number(resolvedMO.prix);
            }

            if (moMap.has(moKey)) {
              const item = moMap.get(moKey);
              item.quantite += (l.nbreHeure ?? l.heures ?? 1);
              if ((item.prixUnitaire == null || item.prixUnitaire === 0) && unitPrice > 0) {
                item.prixUnitaire = unitPrice;
              }
            } else {
              moMap.set(moKey, {
                id: l.id,
                dateHeureSaisie: l.dateHeureSaisie ?? null,
                mo: resolvedMO,
                quantite: l.nbreHeure ?? l.heures ?? 1,
                prixUnitaire: unitPrice,
                tauxRemise: Number(l.tauxRemise) || 0
              });
            }
          }

          this.lignesMO = Array.from(moMap.values());
        }

        this.loading = false;
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.loading = false;
        this.errorMessage = err.error?.message || 'Impossible de charger les données.';
        this.cdr.markForCheck();
      }
    });
  }

  onPiecePdpSelected(pieceId: any): void {
    if (!pieceId) {
      this.prixAjouterPdp = null;
      return;
    }
    const p = this.piecesPdpList.find(item => item.id === Number(pieceId)) || this.allPieces.find(item => item.id === Number(pieceId));
    if (p) {
      const price = p.prixUnitaire ?? null;
      this.prixAjouterPdp = price != null ? Number(price) : null;
    }
  }

  onPiecePdgSelected(pieceId: any): void {
    if (!pieceId) {
      this.prixTotalAjouterPdg = null;
      this.selectedPiecePdgUnitPrice = 0;
      return;
    }
    const p = this.piecesPdgList.find(item => item.id === Number(pieceId)) || this.allPieces.find(item => item.id === Number(pieceId));
    if (p) {
      const price = p.prixUnitaire ?? null;
      this.selectedPiecePdgUnitPrice = price != null ? Number(price) : 0;
      this.prixTotalAjouterPdg = price != null ? this.selectedPiecePdgUnitPrice * (this.qteAjouterPdg || 1) : null;
    }
  }

  onQteAjouterPdgChange(): void {
    const selectedPiece = this.selectedPiecePdg;
    if (selectedPiece?.prixUnitaire != null) {
      this.prixTotalAjouterPdg = this.selectedPiecePdgUnitPrice * (this.qteAjouterPdg || 1);
    }
  }

  onMoSelected(moId: any): void {
    if (!moId) {
      this.prixAjouterMO = null;
      return;
    }
    const m = this.moList.find(item => item.id === Number(moId)) || this.allMO.find(item => item.id === Number(moId));
    if (m) {
      const price = m.prix ?? (m as any).tarifHoraire ?? (m as any).prixUnitaire ?? null;
      this.prixAjouterMO = price != null ? Number(price) : null;
    }
  }

  addPiecePdp(): void {
    if (this.isReadOnly) return;
    if (!this.piecePdpAjouter || this.qteAjouterPdp <= 0) return;
    const p = this.piecesPdpList.find(item => item.id === Number(this.piecePdpAjouter)) || this.allPieces.find(item => item.id === Number(this.piecePdpAjouter));
    if (!p) return;

    const defaultPrice = p.prixUnitaire;
    if (defaultPrice == null || Number(defaultPrice) < 0) {
      this.errorMessage = 'Le prix de cette PDP doit être renseigné dans le catalogue avant son utilisation.';
      return;
    }
    const unitPrice = Number(defaultPrice);

    const qteDejaDemandee = this.lignesPieces.filter(l => !l.isCustom && l.piece?.id === p.id).reduce((sum, l) => sum + l.quantite, 0);
    this.lignesPieces.push({
        dateHeureSaisie: new Date().toISOString(),
        isCustom: false,
        piece: p,
        quantite: this.qteAjouterPdp,
        prixUnitaire: unitPrice,
        tauxRemise: 0,
        stockDisponible: (p.stockMagasin ?? 0) + (p.stockAtelier ?? 0),
        manquant: Math.max(0, qteDejaDemandee + this.qteAjouterPdp - (p.stockMagasin ?? 0)),
        aSortirMagasin: Math.max(0, qteDejaDemandee + this.qteAjouterPdp - (p.stockMagasin ?? 0)) > 0 ? 0 : 1
      });

    this.piecePdpAjouter = null;
    this.qteAjouterPdp = 1;
    this.prixAjouterPdp = null;
  }

  addPiecePdg(): void {
    if (this.isReadOnly) return;
    if (!this.piecePdgAjouter || this.qteAjouterPdg <= 0) return;
    const p = this.piecesPdgList.find(item => item.id === Number(this.piecePdgAjouter)) || this.allPieces.find(item => item.id === Number(this.piecePdgAjouter));
    if (!p) return;

    const cataloguePrice = p.prixUnitaire;
    const qte = Number(this.qteAjouterPdg) || 1;
    if (cataloguePrice == null && (this.prixTotalAjouterPdg == null || this.prixTotalAjouterPdg < 0)) {
      this.errorMessage = 'Le prix de cette PDG est absent du catalogue. Saisissez un prix pour cette ligne.';
      return;
    }
    const total = cataloguePrice != null ? Number(cataloguePrice) * qte : Number(this.prixTotalAjouterPdg);
    const unitPrice = qte > 0 ? Math.round(total / qte) : 0;

    this.lignesPieces.push({
        dateHeureSaisie: new Date().toISOString(),
        isCustom: false,
        piece: p,
        quantite: qte,
        prixTotal: total,
        prixUnitaire: unitPrice,
        tauxRemise: 0,
        stockDisponible: (p.stockMagasin ?? 0) + (p.stockAtelier ?? 0),
        manquant: Math.max(0, qte - (p.stockMagasin ?? 0)),
        aSortirMagasin: Math.max(0, qte - (p.stockMagasin ?? 0)) > 0 ? 0 : 1
      });

    this.piecePdgAjouter = null;
    this.qteAjouterPdg = 1;
    this.prixTotalAjouterPdg = null;
    this.selectedPiecePdgUnitPrice = 0;
  }

  addPieceCustom(): void {
    if (this.isReadOnly) return;
    if (!this.pieceCustomDesignation.trim() || this.pieceCustomQuantite <= 0) return;

    const total = this.pieceCustomPrixTotal != null && this.pieceCustomPrixTotal >= 0 ? Number(this.pieceCustomPrixTotal) : 0;
    const qte = Number(this.pieceCustomQuantite) || 1;
    const unitPrice = qte > 0 ? Math.round(total / qte) : 0;
    const des = this.pieceCustomDesignation.trim();
    const normalizedDesignation = des.replace(/\s+/g, ' ').toLocaleLowerCase();
    const existing = this.lignesPieces.find(line => line.isCustom
      && (line.designationPds || '').replace(/\s+/g, ' ').trim().toLocaleLowerCase() === normalizedDesignation
      && Math.round(Number(line.prixUnitaire) || 0) === unitPrice
      && (Number(line.tauxRemise) || 0) === 0);

    if (existing) {
      existing.quantite += qte;
      existing.prixUnitaire = unitPrice;
      existing.prixTotal = unitPrice * existing.quantite;
      this.pieceCustomDesignation = '';
      this.pieceCustomPrixTotal = null;
      this.pieceCustomQuantite = 1;
      this.cdr.markForCheck();
      return;
    }

    this.lignesPieces.push({
        dateHeureSaisie: new Date().toISOString(),
        isCustom: true,
        designationPds: des,
        prixTotal: total,
        prixUnitaire: unitPrice,
        tauxRemise: 0,
        quantite: qte,
        manquant: 0,
        aSortirMagasin: 0
      });
    this.pieceCustomDesignation = '';
    this.pieceCustomPrixTotal = null;
    this.pieceCustomQuantite = 1;
    this.cdr.markForCheck();
  }

  removePiece(index: number): void {
    if (this.isReadOnly) return;
    this.lignesPieces.splice(index, 1);
  }

  removePieceItem(item: LignePiece): void {
    if (this.isReadOnly) return;
    const idx = this.lignesPieces.indexOf(item);
    if (idx !== -1) {
      this.lignesPieces.splice(idx, 1);
      this.cdr.markForCheck();
    }
  }

  onPdgPrixTotalChange(l: LignePiece): void {
    const q = Number(l.quantite) || 1;
    const tot = l.prixTotal != null ? Number(l.prixTotal) : 0;
    l.prixUnitaire = q > 0 ? Math.round(tot / q) : 0;
    this.cdr.markForCheck();
  }

  onPdsPrixTotalChange(l: LignePiece): void {
    const q = Number(l.quantite) || 1;
    const tot = l.prixTotal != null ? Number(l.prixTotal) : 0;
    l.prixUnitaire = q > 0 ? Math.round(tot / q) : 0;
    this.cdr.markForCheck();
  }

  onPieceQuantiteChange(l: LignePiece): void {
    const q = Number(l.quantite) || 1;
    if (!l.isCustom && l.piece?.type === 'PDG' && l.piece.prixUnitaire != null) {
      l.prixUnitaire = Number(l.piece.prixUnitaire);
      l.prixTotal = l.prixUnitaire * q;
    } else if (l.isCustom || l.piece?.type === 'PDG') {
      if (l.prixTotal != null && l.prixTotal > 0) {
        l.prixUnitaire = q > 0 ? Math.round(l.prixTotal / q) : 0;
      } else if (l.prixUnitaire != null && l.prixUnitaire > 0) {
        l.prixTotal = (l.prixUnitaire || 0) * q;
      }
    }
    if (l.piece) {
      l.manquant = Math.max(0, (l.quantite || 0) - (l.piece?.stockMagasin ?? 0));
      l.aSortirMagasin = l.manquant > 0 ? 0 : 1;
    }
    this.cdr.markForCheck();
  }

  addMO(): void {
    if (this.isReadOnly) return;
    if (!this.moAjouter || this.qteAjouterMO <= 0) return;
    const m = this.allMO.find(item => item.id === Number(this.moAjouter));
    if (!m) return;
    const unitPrice = this.prixAjouterMO != null && this.prixAjouterMO >= 0 ? this.prixAjouterMO : (m.prix ?? 0);
    this.lignesMO.push({ id: undefined, dateHeureSaisie: new Date().toISOString(), mo: m, quantite: this.qteAjouterMO, prixUnitaire: unitPrice, tauxRemise: 0 });
    this.moAjouter = null;
    this.qteAjouterMO = 1;
    this.prixAjouterMO = null;
  }

  removeMO(index: number): void {
    if (this.isReadOnly) return;
    this.lignesMO.splice(index, 1);
  }

  removeMoItem(item: LigneMO): void {
    if (this.isReadOnly) return;
    const idx = this.lignesMO.indexOf(item);
    if (idx !== -1) {
      this.lignesMO.splice(idx, 1);
      this.cdr.markForCheck();
    }
  }

  get hasAtLeastOneItem(): boolean {
    return (this.lignesPieces && this.lignesPieces.length > 0) || (this.lignesMO && this.lignesMO.length > 0);
  }

  validateStep(): void {
    this.saveStep3();
  }

  saveStep3(): void {
    if (this.isReadOnly) {
      this.router.navigate(['/app/ordres-reparation', this.ordreId, 'proforma']);
      return;
    }
    if (!this.hasAtLeastOneItem) {
      this.errorMessage = "Veuillez ajouter au moins une pièce détachée ou une prestation de main-d'œuvre pour continuer.";
      this.cdr.markForCheck();
      return;
    }

    const tauxRemiseInvalide = [...this.lignesPieces, ...this.lignesMO]
      .some(l => !Number.isFinite(Number(l.tauxRemise ?? 0)) || Number(l.tauxRemise ?? 0) < 0 || Number(l.tauxRemise ?? 0) > 100);
    if (tauxRemiseInvalide) {
      this.errorMessage = 'Chaque remise doit être comprise entre 0 et 100 %.';
      this.cdr.markForCheck();
      return;
    }

    const payloadLignesPieces = this.lignesPieces.map(l => {
      const pieceId = l.isCustom ? null : (l.piece?.id ?? null);
      const catPiece = pieceId ? this.allPieces.find(p => p.id === pieceId) : null;
      let finalPrice = 0;
      if (l.isCustom || l.piece?.type === 'PDG') {
        if (l.prixTotal != null && (l.quantite || 1) > 0) {
          finalPrice = Math.round(Number(l.prixTotal) / Number(l.quantite));
        } else if (l.prixUnitaire != null) {
          finalPrice = Number(l.prixUnitaire);
        }
      } else if (catPiece?.prixUnitaire != null) {
        finalPrice = Number(catPiece.prixUnitaire);
      } else if (l.piece?.prixUnitaire != null) {
        finalPrice = Number(l.piece.prixUnitaire);
      }

      return {
        id: l.id,
        pieceId,
        quantite: l.quantite,
        prix: finalPrice,
        tauxRemise: Math.max(0, Math.min(100, Number(l.tauxRemise) || 0)),
        isCustom: l.isCustom ?? false,
        designationPds: l.isCustom ? l.designationPds : undefined,
        dateHeureSaisie: l.dateHeureSaisie || new Date().toISOString(),
      };
    });

    const payloadLignesMO = this.lignesMO.map(l => {
      const moId = l.mo.id;
      const catMO = this.allMO.find(m => m.id === moId);
      let finalPrice = 0;
      if (l.prixUnitaire != null && Number(l.prixUnitaire) >= 0) {
        finalPrice = Number(l.prixUnitaire);
      } else if (catMO?.prix != null) {
        finalPrice = Number(catMO.prix);
      } else if (l.mo?.prix != null) {
        finalPrice = Number(l.mo.prix);
      }

      return {
        id: l.id,
        mainDoeuvreId: moId,
        nbreHeure: l.quantite,
        prix: finalPrice,
        tauxRemise: Math.max(0, Math.min(100, Number(l.tauxRemise) || 0)),
        dateHeureSaisie: l.dateHeureSaisie || new Date().toISOString(),
      };
    });

    const payload: StepPiecesMoDto = {
      lignesPieces: payloadLignesPieces,
      lignesMainDoeuvres: payloadLignesMO,
    };

    this.saving = true;
    this.ordreService.updateStepPiecesMo(this.ordreId, payload).subscribe({
      next: () => {
        this.ordreService.updateStatut(this.ordreId, 'PROFORMA').subscribe({
          next: () => {},
          error: () => {}
        });
        this.saving = false;
        this.successMessage = 'Pièces et main-d’œuvre enregistrées.';
        this.cdr.markForCheck();
        setTimeout(() => {
          this.router.navigate(['/app/ordres-reparation', this.ordreId, 'proforma']);
        }, 500);
      },
      error: (err) => {
        this.saving = false;
        this.errorMessage = err.error?.message || 'Erreur lors de la sauvegarde des pièces et MO.';
        this.cdr.markForCheck();
      }
    });
  }

  formatPiece = (p: any) => {
    if (!p) return '';
    const ref = p.reference ? `${p.reference} — ` : '';
    const des = p.designation || '';
    const price = p.prixUnitaire ?? null;
    const prix = price != null ? ` (${price} FCFA)` : '';
    return `${ref}${des}${prix}`;
  };

  formatMO = (m: any) => {
    if (!m) return '';
    const price = m.prix ?? m.tarifHoraire ?? m.prixUnitaire ?? null;
    const prix = price != null ? ` (${price} FCFA)` : '';
    return `${m.description || ''}${prix}`;
  };
}
