export interface NoteDePrixModel {
  id: number;
  numero: string;
  dateCreation: string;
  dateModification?: string;
  montantHT: number;
  montantTotal: number;
  montantTVA?: number;
  tvaApplicable?: boolean | null;
  montantPaye: number;
  montantTimbrePaye?: number;
  montantEncaisse?: number;
  resteAPayer: number;
  statutPaiement?: 'NON_PAYE' | 'PARTIEL' | 'PAYE' | string;
  /** Date de validation par l'agent ; null tant qu'une note payée n'est pas validée. */
  dateValidation?: string | null;
  statut?: string;
  agentId?: number;
  agentNom?: string;
  remarque?: string | null;
  kilometrage?: number;
  clientId?: number | null;
  clientNom?: string | null;
  clientNumero?: string | null;
  numeroClient?: string | null;
  clientMatricule?: string | null;
  vehiculeId?: number | null;
  vehiculeImmatriculation?: string | null;
  immatriculation?: string | null;
  numeroChassis?: string | null;
  marque?: string | null;
  modele?: string | null;
  numeroBonDeCommande?: string | null;
  modePaiement?: string | null;
  montantAutre?: number;
  ordreReparationId?: number | null;
  numeroOrdreReparation?: string | null;
  lignesPieces: {
    id: number;
    pieceId?: number | null;
    designationPiece: string;
    designationPds?: string | null;
    type?: string | null;
    typePiece?: string | null;
    isCustom?: boolean | null;
    referencePiece?: string | null;
    quantite: number;
    prix: number;
    montantTotal: number;
    dateHeureSaisie?: string | null;
  }[];
  lignesMainDoeuvres: { id: number; mainDoeuvreId: number; descriptionMainDoeuvre: string; nbreHeure: number; tarifHoraire: number; montantTotal: number; dateHeureSaisie?: string | null }[];
}

export interface PaiementNoteDePrixModel {
  id: number;
  montant: number;
  modePaiement: string;
  datePaiement: string;
  acteurId: number | null;
}

export interface NoteDePrixCreateRequest {
  clientId?: number | null;
  vehiculeId?: number | null;
  ordreReparationId?: number | null;
  kilometrage?: number | null;
  numeroBonDeCommande?: string | null;
  remarque?: string | null;
  modePaiement?: string | null;
  appliquerTVA?: boolean;
  montantAutre?: number | null;
  lignesPieces?: { pieceId: number; quantite: number; prix: number }[];
  lignesMainDoeuvres?: { mainDoeuvreId: number; nbreHeure: number; tarifHoraire: number }[];
}
