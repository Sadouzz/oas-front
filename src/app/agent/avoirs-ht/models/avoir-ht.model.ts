import {
  AvoirLigneMainDoeuvreInput,
  AvoirLignePieceInput,
} from '../../../shared/models/avoir-retournable.model';

export interface AvoirHTLignePiece {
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

export interface AvoirHTLigneMainDoeuvre {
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

export interface AvoirHT {
  id: number;
  numero: string;
  dateCreation: string;
  noteDePrixId?: number | null;
  noteDePrixNumero?: string | null;
  montantHT: number;
  montantTotal: number;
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
  lignesPieces: AvoirHTLignePiece[];
  lignesMainDoeuvres: AvoirHTLigneMainDoeuvre[];
}

export type AvoirHTResponse = AvoirHT;

export interface AvoirHTCreateRequest {
  noteDePrixId: number;
  kilometrage?: number | null;
  remarque?: string | null;
  lignesPieces?: AvoirLignePieceInput[];
  lignesMainDoeuvres?: AvoirLigneMainDoeuvreInput[];
}
