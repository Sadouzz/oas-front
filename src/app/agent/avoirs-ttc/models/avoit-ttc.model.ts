import {
  AvoirLigneMainDoeuvreInput,
  AvoirLignePieceInput,
} from '../../../shared/models/avoir-retournable.model';

export interface AvoirTTCLignePiece {
  id: number;
  ligneSourceId?: number | null;
  pieceId?: number | null;
  designationPiece: string;
  referencePiece?: string | null;
  quantite: number;
  prix: number;
  tauxRemise?: number | null;
  montantTotal: number;
  dateHeureSaisie?: string | null;
}

export interface AvoirTTCLigneMainDoeuvre {
  id: number;
  ligneSourceId?: number | null;
  mainDoeuvreId?: number | null;
  descriptionMainDoeuvre: string;
  nbreHeure: number;
  tarifHoraire: number;
  tauxRemise?: number | null;
  montantTotal: number;
  dateHeureSaisie?: string | null;
}

export interface AvoirTTC {
  id: number;
  numero: string;
  dateCreation: string;
  factureId?: number | null;
  factureNumero?: string | null;
  montantHT: number;
  montantTVA: number;
  tvaApplicable?: boolean | null;
  montantTTC: number;
  montantTimbre: number;
  montantTotal: number;
  tauxRemiseClient?: number | null;
  montantRemiseClient?: number | null;
  agentNom: string | null;
  remarque: string | null;
  kilometrage: number | null;
  clientId: number | null;
  clientNom: string | null;
  vehiculeId: number | null;
  immatriculation: string | null;
  marque: string | null;
  modele: string | null;
  annee: number | null;
  numeroBonDeCommande: string | null;
  lignesPieces: AvoirTTCLignePiece[];
  lignesMainDoeuvres: AvoirTTCLigneMainDoeuvre[];
}

export type AvoirTTCResponse = AvoirTTC;

export interface AvoirTTCCreateRequest {
  factureId: number;
  kilometrage?: number | null;
  remarque?: string | null;
  lignesPieces?: AvoirLignePieceInput[];
  lignesMainDoeuvres?: AvoirLigneMainDoeuvreInput[];
}
