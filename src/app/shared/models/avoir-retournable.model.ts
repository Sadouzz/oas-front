export interface LignePieceRetournableDto {
  ligneSourceId: number;
  pieceId: number | null;
  designationPiece: string | null;
  referencePiece: string | null;
  isCustom: boolean;
  prixUnitaire: number;
  tauxRemise: number;
  quantiteFacturee: number;
  quantiteDejaRetournee: number;
  quantiteRestante: number;
}

export interface LigneMainDoeuvreRetournableDto {
  ligneSourceId: number;
  mainDoeuvreId: number | null;
  descriptionMainDoeuvre: string | null;
  tarifHoraire: number;
  tauxRemise: number;
  nbreHeureFacture: number;
  nbreHeureDejaRetourne: number;
  nbreHeureRestant: number;
}

export interface DocumentRetournableResponseDto {
  documentId: number;
  numero: string;
  typeDocument: 'FACTURE' | 'NOTE_DE_PRIX';
  dateCreation: string;
  clientId: number | null;
  clientNom: string | null;
  vehiculeId: number | null;
  immatriculation: string | null;
  marque: string | null;
  modele: string | null;
  kilometrage: number | null;
  montantHT: number;
  montantTVA: number;
  montantTimbre: number;
  montantTTC: number | null;
  montantTotal: number;
  montantPaye: number;
  resteAPayer: number;
  tvaApplicable: boolean;
  tauxTvaEffectif: number;
  timbreFiscalRate: number | null;
  tauxRemiseClient: number;
  lignesPieces: LignePieceRetournableDto[];
  lignesMainDoeuvres: LigneMainDoeuvreRetournableDto[];
}

export interface AvoirLignePieceInput {
  ligneSourceId: number;
  quantite: number;
}

export interface AvoirLigneMainDoeuvreInput {
  ligneSourceId: number;
  nbreHeure: number;
}

/** Modification d'un avoir : les lignes envoyées sont l'état final voulu de l'avoir. */
export interface AvoirUpdateRequest {
  kilometrage?: number | null;
  remarque?: string | null;
  lignesPieces?: AvoirLignePieceInput[];
  lignesMainDoeuvres?: AvoirLigneMainDoeuvreInput[];
}
