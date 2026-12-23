import { lignesProformaPourMainDoeuvre } from './main-doeuvre-proforma.util';

describe('Association des mains-d’œuvre au proforma', () => {
  it('ignore les identifiants de ligne et les descriptions partielles', () => {
    const lignes = [{ id: 1, mainDoeuvreId: 3, descriptionMainDoeuvre: 'Test', tauxRemise: 15 }];
    expect(lignesProformaPourMainDoeuvre(lignes, { id: 1, description: 'Test 1' })).toEqual([]);
    expect(lignesProformaPourMainDoeuvre(lignes, { id: 3, description: 'Test 3' })).toEqual(lignes);
  });

  it('conserve uniquement les lignes du catalogue correspondant', () => {
    const lignes = [
      { id: 7, mainDoeuvreId: 3, tauxRemise: 15 },
      { id: 8, mainDoeuvreId: 4, tauxRemise: 0 }
    ];
    expect(lignesProformaPourMainDoeuvre(lignes, { id: 4 })).toEqual([lignes[1]]);
    expect(lignesProformaPourMainDoeuvre(lignes, { id: 5 })).toEqual([]);
  });

  it('ne rapproche les anciennes lignes sans identifiant que par un libellé complet unique', () => {
    const ligne = { descriptionMainDoeuvre: ' Test 3 ' };
    expect(lignesProformaPourMainDoeuvre([ligne], { id: 3, description: 'test 3' })).toEqual([ligne]);
    expect(lignesProformaPourMainDoeuvre([ligne, ligne], { id: 3, description: 'test 3' })).toEqual([]);
    expect(lignesProformaPourMainDoeuvre([{ ...ligne, mainDoeuvreId: 4 }], { id: 3, description: 'test 3' })).toEqual([]);
  });
});
