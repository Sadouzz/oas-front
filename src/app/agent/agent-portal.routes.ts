import { Routes } from '@angular/router';
import { clientGuard } from '../core/guards/client.guard';
import { staffGuard } from '../core/guards/staff.guard';
import { multiRoleGuard } from '../core/guards/multi-role.guard';

/** Rôles autorisés sur /api/recus */
const RECU_ROLES = ['ROLE_AGENT', 'ROLE_SUPER_AGENT', 'ROLE_MASTER', 'ROLE_CHEF_ATELIER', 'ROLE_AGENT_MAGASIN'];

export const AGENT_PORTAL_ROUTES: Routes = [
  { path: 'connexion', redirectTo: '/login', pathMatch: 'full' },
  { path: 'inscription', redirectTo: '/register', pathMatch: 'full' },
  {
    path: '',
    loadComponent: () => import('./layout/layout.component').then(m => m.LayoutComponent),
    canActivate: [staffGuard],
    children: [
        {
          path: '',
          redirectTo: 'dashboard',
          pathMatch: 'full'
        },
        {
          path: 'tableau-de-bord',
          redirectTo: 'dashboard',
          pathMatch: 'full'
        },
        {
          path: 'profil',
          loadComponent: () =>
            import('../agent/profil/profil.component').then(m => m.ProfilComponent),
        },
        {
          path: 'dashboard',
          loadComponent: () =>
            import('./dashboard/dashboard.component').then(m => m.DashboardComponent),
        },
        {
          path: 'clients',
          loadComponent: () =>
            import('./clients/clients.component').then(m => m.ClientsComponent),
        },
        {
          path: 'vehicules',
          loadComponent: () =>
            import('./vehicules/vehicules.component').then(m => m.VehiculesComponent),
        },
        {
          path: 'historique-vehicules',
          loadComponent: () =>
            import('./vehicules/historique-vehicules/historique-vehicules.component').then(m => m.HistoriqueVehiculesComponent),
        },
        {
          path: 'pdp',
          loadComponent: () =>
            import('./pieces-detachees/pieces-detachees.component').then(m => m.PiecesDetacheesComponent),
          data: { type: 'PDP' }
        },
        {
          path: 'pieces-detachees',
          redirectTo: 'pdp',
          pathMatch: 'full'
        },
        {
          path: 'pdg',
          loadComponent: () =>
            import('./pieces-detachees/pieces-detachees.component').then(m => m.PiecesDetacheesComponent),
          data: { type: 'PDG' }
        },
        {
          path: 'pieces-generees',
          redirectTo: 'pdg',
          pathMatch: 'full'
        },
        {
          path: 'seuil-alertes',
          loadComponent: () =>
            import('./pieces-detachees/seuil-alertes/seuil-alertes').then(m => m.SeuilAlertes),
        },
        {
          path: 'bons-de-sortie',
          loadComponent: () =>
            import('./bons-de-sortie/bons-de-sortie.component').then(m => m.BonsDeSortieComponent),
        },
        {
          path: 'historique-bs',
          loadComponent: () =>
            import('./bons-de-sortie/historique-bs/historique-bs.component').then(m => m.HistoriqueBsComponent),
        },
        {
          path: 'historique-pieces',
          canActivate: [multiRoleGuard(['ROLE_SUPER_AGENT', 'ROLE_MASTER', 'ROLE_AGENT_MAGASIN'])],
          loadComponent: () =>
            import('./pieces-detachees/historique/historique.component').then(m => m.HistoriqueComponent),
        },
        {
          path: 'stock',
          redirectTo: 'historique-pieces',
          pathMatch: 'full',
        },
        {
          path: 'stock/historique',
          redirectTo: 'historique-pieces',
          pathMatch: 'full',
        },
        {
          path: 'inventaire',
          canActivate: [multiRoleGuard(['ROLE_SUPER_AGENT', 'ROLE_MASTER', 'ROLE_AGENT_MAGASIN'])],
          loadComponent: () =>
            import('./inventaire/inventaire.component').then(m => m.InventaireComponent),
        },
        {
          path: 'fournisseurs',
          canActivate: [multiRoleGuard(['ROLE_SUPER_AGENT', 'ROLE_MASTER', 'ROLE_AGENT_MAGASIN'])],
          loadComponent: () =>
            import('./fournisseurs/fournisseurs.component').then(m => m.FournisseursComponent),
        },
        {
          path: 'diagnostics',
          canActivate: [multiRoleGuard(['ROLE_SUPER_AGENT', 'ROLE_MASTER', 'ROLE_CHEF_ATELIER'])],
          loadComponent: () =>
            import('./diagnostics/diagnostics.component').then(m => m.DiagnosticsComponent),
        },
        {
          path: 'diagnostic',
          redirectTo: 'diagnostics',
          pathMatch: 'full',
        },
        {
          path: 'ordres-reparation',
          canActivate: [multiRoleGuard(['ROLE_SUPER_AGENT', 'ROLE_MASTER', 'ROLE_CHEF_ATELIER'])],
          loadComponent: () =>
            import('./ordres-reparation/ordres-reparation.component').then(m => m.OrdresReparationComponent),
        },
        {
          path: 'ordres-reparation/nouveau',
          canActivate: [multiRoleGuard(['ROLE_SUPER_AGENT', 'ROLE_MASTER', 'ROLE_CHEF_ATELIER'])],
          loadComponent: () =>
            import('./ordres-reparation/ordre-reparation-form/ordre-reparation-form.component').then(
              m => m.OrdreReparationFormComponent
            ),
        },
        {
          path: 'ordres-reparation/:id',
          canActivate: [multiRoleGuard(['ROLE_SUPER_AGENT', 'ROLE_MASTER', 'ROLE_CHEF_ATELIER'])],
          loadComponent: () =>
            import('./ordres-reparation/ordre-reparation-detail/ordre-reparation-detail.component').then(
              m => m.OrdreReparationDetailComponent
          ),
          children: [
            { path: '', redirectTo: 'reception', pathMatch: 'full' },
            {
              path: 'reception',
              loadComponent: () =>
                import('./ordres-reparation/ordre-reparation-detail/steps/step-reception/step-reception.component').then(
                  m => m.StepReceptionComponent
                ),
            },
            {
              path: 'diagnostic',
              loadComponent: () =>
                import('./ordres-reparation/ordre-reparation-detail/steps/step-diagnostic/step-diagnostic.component').then(
                  m => m.StepDiagnosticComponent
                ),
            },
            {
              path: 'pieces-mo',
              loadComponent: () =>
                import('./ordres-reparation/ordre-reparation-detail/steps/step-pieces-mo/step-pieces-mo.component').then(
                  m => m.StepPiecesMoComponent
                ),
            },
            {
              path: 'proforma',
              loadComponent: () =>
                import('./ordres-reparation/ordre-reparation-detail/steps/step-proforma/step-proforma.component').then(
                  m => m.StepProformaComponent
                ),
            },
            {
              path: 'ordre-travail',
              loadComponent: () =>
                import('./ordres-reparation/ordre-reparation-detail/steps/step-ordre-travail/step-ordre-travail.component').then(
                  m => m.StepOrdreTravailComponent
                ),
            },
            {
              path: 'bl',
              loadComponent: () =>
                import('./ordres-reparation/ordre-reparation-detail/steps/step-paiement/step-paiement.component').then(
                  m => m.StepPaiementComponent
                ),
            },
            {
              path: 'paiement',
              redirectTo: 'bl',
              pathMatch: 'full',
            },
            {
              path: 'facturation',
              loadComponent: () =>
                import('./ordres-reparation/ordre-reparation-detail/steps/step-pret-a-livrer/step-pret-a-livrer.component').then(
                  m => m.StepPretALivrerComponent
                ),
            },
            {
              path: 'pret-a-livrer',
              redirectTo: 'facturation',
              pathMatch: 'full',
            },
            {
              path: 'livraison',
              loadComponent: () =>
                import('./ordres-reparation/ordre-reparation-detail/steps/step-livraison/step-livraison.component').then(
                  m => m.StepLivraisonComponent
                ),
            },
            // Redirections de rétro-compatibilité
            { path: 'approvisionnement', redirectTo: 'ordre-travail', pathMatch: 'full' },
            { path: 'bon-sortie', redirectTo: 'ordre-travail', pathMatch: 'full' },
            { path: 'assignation', redirectTo: 'ordre-travail', pathMatch: 'full' },
            { path: 'reparation', redirectTo: 'ordre-travail', pathMatch: 'full' },
            { path: 'cloture', redirectTo: 'livraison', pathMatch: 'full' },
          ],
        },
        {
          path: 'ordres-travail',
          canActivate: [multiRoleGuard(['ROLE_SUPER_AGENT', 'ROLE_MASTER', 'ROLE_CHEF_ATELIER'])],
          loadComponent: () =>
            import('./ordres-travail/ordres-travail.component').then(m => m.OrdresTravailComponent),
        },
        {
          path: 'ordres-travail/:id',
          canActivate: [multiRoleGuard(['ROLE_SUPER_AGENT', 'ROLE_MASTER', 'ROLE_CHEF_ATELIER'])],
          loadComponent: () =>
            import('./ordres-travail/ordre-travail-detail/ordre-travail-detail.component').then(
              m => m.OrdreTravailDetailComponent
            ),
          children: [
            { path: '', redirectTo: 'recapitulatif', pathMatch: 'full' },
            {
              path: 'recapitulatif',
              loadComponent: () =>
                import('./ordres-travail/ordre-travail-detail/steps/step-recapitulatif/step-recapitulatif.component').then(
                  m => m.StepRecapitulatifComponent
                ),
            },
            {
              path: 'approvisionnement',
              redirectTo: 'bon-sortie',
              pathMatch: 'full',
            },
            {
              path: 'bon-sortie',
              loadComponent: () =>
                import('./ordres-travail/ordre-travail-detail/steps/step-bon-sortie/step-bon-sortie.component').then(
                  m => m.StepBonSortieComponent
                ),
            },
            // Redirections pour les étapes retirées de l'OT
            { path: 'assignation', redirectTo: 'bon-sortie', pathMatch: 'full' },
            { path: 'reparation', redirectTo: 'bon-sortie', pathMatch: 'full' },
            { path: 'paiement', redirectTo: 'bon-sortie', pathMatch: 'full' },
            { path: 'pret-a-livrer', redirectTo: 'bon-sortie', pathMatch: 'full' },
            { path: 'livraison', redirectTo: 'bon-sortie', pathMatch: 'full' },
          ],
        },
        {
          path: 'techniciens',
          canActivate: [multiRoleGuard(['ROLE_SUPER_AGENT', 'ROLE_MASTER', 'ROLE_CHEF_ATELIER'])],
          loadComponent: () =>
            import('./techniciens/techniciens.component').then(m => m.TechniciensComponent),
        },
        {
          path: 'rendezvous',
          canActivate: [multiRoleGuard(['ROLE_SUPER_AGENT', 'ROLE_MASTER', 'ROLE_CHEF_ATELIER', 'ROLE_AGENT'])],
          loadComponent: () =>
            import('./rendezvous/rendezvous.component').then(m => m.RendezVousComponent),
        },
        {
          path: 'notes-prix',
          canActivate: [multiRoleGuard(['ROLE_SUPER_AGENT', 'ROLE_MASTER', 'ROLE_CHEF_ATELIER', 'ROLE_AGENT'])],
          loadComponent: () =>
            import('./notes-prix/notes-prix.component').then(m => m.NotesPrixComponent),
        },
        {
          path: 'notes-de-prix',
          redirectTo: 'notes-prix',
          pathMatch: 'full',
        },
        {
          path: 'devis-previsionnels',
          canActivate: [multiRoleGuard(['ROLE_SUPER_AGENT', 'ROLE_MASTER', 'ROLE_CHEF_ATELIER'])],
          loadComponent: () =>
            import('./devis-previsionnels/devis-previsionnels.component').then(m => m.DevisPrevisionnelsComponent),
        },
        {
          path: 'devis',
          canActivate: [multiRoleGuard(['ROLE_SUPER_AGENT', 'ROLE_MASTER', 'ROLE_CHEF_ATELIER', 'ROLE_AGENT'])],
          loadComponent: () =>
            import('./devis-previsionnels/devis-previsionnels.component').then(m => m.DevisPrevisionnelsComponent),
        },
        {
          path: 'bons-commande',
          loadComponent: () =>
            import('./bons-commande/bons-commande.component').then(m => m.BonsCommandeComponent),
        },
        {
          path: 'bons-reception',
          loadComponent: () =>
            import('./bons-reception/bons-reception.component').then(m => m.BonsReceptionComponent),
        },
        {
          path: 'bons-livraison',
          loadComponent: () =>
            import('./bons-livraison/bons-livraison.component').then(m => m.BonsLivraisonComponent),
        },
        {
          path: 'proformas',
          loadComponent: () =>
            import('./proforma/proforma.component').then(m => m.ProformaComponent),
        },
        {
          path: 'factures',
          loadComponent: () =>
            import('./factures/factures.component').then(m => m.FacturesComponent),
        },
        {
          path: 'avoirs-ttc',
          loadComponent: () =>
            import('./avoirs-ttc/avoirs-ttc').then(m => m.AvoirsTtc),
        },
        {
          path: 'avoirs-ht',
          loadComponent: () =>
            import('./avoirs-ht/avoirs-ht').then(m => m.AvoirsHt),
        },
        {
          path: 'gestion-tva',
          canActivate: [multiRoleGuard(['ROLE_SUPER_AGENT', 'ROLE_MASTER'])],
          loadComponent: () =>
            import('./gestion-tva/gestion-tva.component').then(m => m.GestionTvaComponent),
        },
        {
          path: 'gestion-recu',
          canActivate: [multiRoleGuard(RECU_ROLES)],
          loadComponent: () =>
            import('./gestion-recu/gestion-recu.component').then(m => m.GestionRecuComponent),
        },
        {
          path: 'gestion-recu/client/:clientId',
          canActivate: [multiRoleGuard(RECU_ROLES)],
          loadComponent: () =>
            import('./gestion-recu/recu-detail/recu-detail.component').then(m => m.RecuDetailComponent),
        },
        {
          path: 'gestion-recu/:id',
          canActivate: [multiRoleGuard(RECU_ROLES)],
          loadComponent: () =>
            import('./gestion-recu/recu-detail/recu-detail.component').then(m => m.RecuDetailComponent),
        },
        {
          path: 'historique-facturation',
          canActivate: [multiRoleGuard(['ROLE_AGENT', 'ROLE_SUPER_AGENT', 'ROLE_MASTER', 'ROLE_CHEF_ATELIER', 'ROLE_AGENT_MAGASIN'])],
          loadComponent: () =>
            import('./historique-facturation/historique-facturation.component').then(m => m.HistoriqueFacturationComponent),
        },
        {
          path: 'tva',
          canActivate: [multiRoleGuard(['ROLE_AGENT', 'ROLE_SUPER_AGENT', 'ROLE_MASTER'])],
          loadComponent: () =>
            import('./tva/tva-declaration.component').then(m => m.TvaDeclarationComponent),
        },
        {
          path: 'admin',
          canActivate: [multiRoleGuard(['ROLE_SUPER_AGENT', 'ROLE_MASTER'])],
          children: [
            {
              path: 'pdf-templates',
              loadComponent: () => import('./admin/pdf-templates/pdf-templates.component').then(m => m.PdfTemplatesComponent),
            },
            {
              path: 'users',
              loadComponent: () =>
                import('./admin/users/users.component').then(m => m.UsersComponent),
            },
            {
              path: 'garages',
              loadComponent: () =>
                import('./admin/garages/garages.component').then(m => m.GaragesComponent),
            },
            {
              path: 'history',
              loadComponent: () =>
                import('./admin/history/history.component').then(m => m.HistoryComponent),
            },
            {
              path: 'main-doeuvre',
              loadComponent: () =>
                import('./main-doeuvre/main-doeuvre.component').then(m => m.MainDoeuvreComponent),
            },
            {
              path: 'parametres',
              children: [
                { path: '', redirectTo: 'depots', pathMatch: 'full' },
                {
                  path: 'depots',
                  loadComponent: () =>
                    import('./parametres/depots/depots.component').then(m => m.DepotsComponent),
                },
                {
                  path: 'categories',
                  loadComponent: () =>
                    import('./parametres/categories/categories.component').then(m => m.CategoriesComponent),
                },
                {
                  path: 'categories-main-doeuvre',
                  loadComponent: () =>
                    import('./parametres/categories-main-doeuvre/categories-main-doeuvre.component').then(m => m.CategoriesMainDoeuvreComponent),
                },
                {
                  path: 'fiche-atelier',
                  loadComponent: () =>
                    import('./parametres/fiche-atelier/fiche-atelier-config.component').then(m => m.FicheAtelierConfigComponent),
                },
              ],
            },
          ],
        },
        {
          path: 'fiches-atelier',
          canActivate: [multiRoleGuard(['ROLE_SUPER_AGENT', 'ROLE_MASTER', 'ROLE_CHEF_ATELIER', 'ROLE_AGENT'])],
          loadComponent: () =>
            import('./fiches-atelier/fiches-atelier-list/fiches-atelier-list').then(m => m.FichesAtelierList),
        },
        {
          path: 'fiches-atelier/:id',
          canActivate: [multiRoleGuard(['ROLE_SUPER_AGENT', 'ROLE_MASTER', 'ROLE_CHEF_ATELIER', 'ROLE_AGENT'])],
          loadComponent: () =>
            import('./fiches-atelier/fiche-atelier-details/fiche-atelier-details').then(m => m.FicheAtelierDetails),
        },
        {
          path: 'admin/fiches-atelier/new',
          canActivate: [multiRoleGuard(['ROLE_SUPER_AGENT', 'ROLE_MASTER', 'ROLE_CHEF_ATELIER', 'ROLE_AGENT'])],
          loadComponent: () =>
            import('./admin/fiches-atelier/fiches-atelier').then(m => m.FichesAtelier),
        },
        {
          path: 'admin/fiches-atelier/new/:rendezVousId',
          canActivate: [multiRoleGuard(['ROLE_SUPER_AGENT', 'ROLE_MASTER', 'ROLE_CHEF_ATELIER', 'ROLE_AGENT'])],
          loadComponent: () =>
            import('./admin/fiches-atelier/fiches-atelier').then(m => m.FichesAtelier),
        },
        {
          path: '**',
          redirectTo: 'dashboard',
        },
      ],
    },
];
