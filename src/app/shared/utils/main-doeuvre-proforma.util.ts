interface LigneMainDoeuvreSource {
  mainDoeuvreId?: number | null;
  mainDoeuvre?: { id?: number | null; description?: string | null } | null;
  descriptionMainDoeuvre?: string | null;
  designation?: string | null;
  nom?: string | null;
}

interface MainDoeuvreCatalogue {
  id?: number | null;
  description?: string | null;
}

/** Associe une prestation aux lignes du proforma, sans confondre leurs identifiants. */
export function lignesProformaPourMainDoeuvre<T extends LigneMainDoeuvreSource>(
  lignes: T[], mo: MainDoeuvreCatalogue | null | undefined
): T[] {
  if (!mo) return [];
  const id = Number(mo.id) || 0;
  const normaliser = (valeur: string | null | undefined) =>
    String(valeur ?? '').replace(/\s+/g, ' ').trim().toLocaleLowerCase();
  const description = normaliser(mo.description);
  const parId = id ? lignes.filter(l => Number(l.mainDoeuvreId ?? l.mainDoeuvre?.id ?? 0) === id) : [];
  if (parId.length) return parId;

  // Les anciennes lignes sans identifiant catalogue peuvent être rapprochées
  // par leur libellé complet, uniquement si ce rapprochement est unique.
  if (!description) return [];
  const correspondances = lignes.filter(l =>
    !Number(l.mainDoeuvreId ?? l.mainDoeuvre?.id ?? 0) &&
    normaliser(l.descriptionMainDoeuvre ?? l.designation ?? l.nom ?? l.mainDoeuvre?.description) === description
  );
  return correspondances.length === 1 ? correspondances : [];
}
