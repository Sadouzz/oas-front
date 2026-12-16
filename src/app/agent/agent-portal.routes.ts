import { permissionGuard } from '../core/guards/permission.guard';
import { Routes } from '@angular/router';
import { clientGuard } from '../core/guards/client.guard';
import { staffGuard } from '../core/guards/staff.guard';
import { multiRoleGuard } from '../core/guards/multi-role.guard';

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
          canActivate: [permissionGuard('CUSTOMER_READ')],
          loadComponent: () =>
            import('./clients/clients.component').then(m => m.ClientsComponent),
        },
        {
          path: 'vehicules',
          canActivate: [permissionGuard('VEHICLE_READ')],
          loadComponent: () =>
            import('./vehicules/vehicules.component').then(m => m.VehiculesComponent),
        },
        {
          path: 'historique-vehicules',
          canActivate: [permissionGuard('VEHICLE_READ')],
          loadComponent: () =>
            import('./vehicules/historique-vehicules/historique-vehicules.component').then(m => m.HistoriqueVehiculesComponent),
        },
        {
          path: 'pdp',
          canActivate: [permissionGuard('PART_READ')],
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
          canActivate: [permissionGuard('PART_READ')],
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
          canActivate: [permissionGuard('STOCK_ALERT_READ')],
          loadComponent: () =>
            import('./pieces-detachees/seuil-alertes/seuil-alertes').then(m => m.SeuilAlertes),
        },
        {
          path: 'bons-de-sortie',
          canActivate: [permissionGuard('STOCK_ISSUE_READ')],
          loadComponent: () =>
            import('./bons-de-sortie/bons-de-sortie.component').then(m => m.BonsDeSortieComponent),
        },
        {
          path: 'historique-bs',
          canActivate: [permissionGuard('STOCK_ISSUE_READ')],
          loadComponent: () =>
            import('./bons-de-sortie/historique-bs/historique-bs.component').then(m => m.HistoriqueBsComponent),
        },
        {
          path: 'historique-pieces',
          canActivate: [permissionGuard('PART_HISTORY')],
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
          canActivate: [permissionGuard('INVENTORY_READ')],
          loadComponent: () =>
            import('./inventaire/inventaire.component').then(m => m.InventaireComponent),
        },
        {
          path: 'fournisseurs',
          canActivate: [permissionGuard('SUPPLIER_READ')],
          loadComponent: () =>
            import('./fournisseurs/fournisseurs.component').then(m => m.FournisseursComponent),
        },
        {
          path: 'diagnostics',
          canActivate: [permissionGuard('DIAGNOSIS_READ')],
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
          canActivate: [permissionGuard('REPAIR_ORDER_READ')],
          loadComponent: () =>
            import('./ordres-reparation/ordres-reparation.component').then(m => m.OrdresReparationComponent),
        },
        {
          path: 'ordres-reparation/nouveau',
          canActivate: [permissionGuard('REPAIR_ORDER_CREATE')],
          loadComponent: () =>
            import('./ordres-reparation/ordre-reparation-form/ordre-reparation-form.component').then(
              m => m.OrdreReparationFormComponent
            ),
        },
        {
          path: 'ordres-reparation/:id',
          canActivate: [permissionGuard('REPAIR_ORDER_READ')],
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
          canActivate: [permissionGuard('DIAGNOSIS_READ')],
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
          canActivate: [permissionGuard('WORK_ORDER_READ')],
          loadComponent: () =>
            import('./ordres-travail/ordres-travail.component').then(m => m.OrdresTravailComponent),
        },
        {
          path: 'ordres-travail/:id',
          canActivate: [permissionGuard('WORK_ORDER_READ')],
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
          canActivate: [permissionGuard('TECHNICIAN_READ')],
          loadComponent: () =>
            import('./techniciens/techniciens.component').then(m => m.TechniciensComponent),
        },
        {
          path: 'rendezvous',
          canActivate: [permissionGuard('APPOINTMENT_READ')],
          loadComponent: () =>
            import('./rendezvous/rendezvous.component').then(m => m.RendezVousComponent),
        },
        {
          path: 'notes-prix',
          canActivate: [permissionGuard('PRICE_NOTE_READ')],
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
          canActivate: [permissionGuard('ESTIMATE_READ')],
          loadComponent: () =>
            import('./devis-previsionnels/devis-previsionnels.component').then(m => m.DevisPrevisionnelsComponent),
        },
        {
          path: 'devis',
          canActivate: [permissionGuard('ESTIMATE_READ')],
          loadComponent: () =>
            import('./devis-previsionnels/devis-previsionnels.component').then(m => m.DevisPrevisionnelsComponent),
        },
        {
          path: 'bons-commande',
          canActivate: [permissionGuard('PURCHASE_ORDER_READ')],
          loadComponent: () =>
            import('./bons-commande/bons-commande.component').then(m => m.BonsCommandeComponent),
        },
        {
          path: 'bons-reception',
          canActivate: [permissionGuard('GOODS_RECEIPT_READ')],
          loadComponent: () =>
            import('./bons-reception/bons-reception.component').then(m => m.BonsReceptionComponent),
        },
        {
          path: 'bons-livraison',
          canActivate: [permissionGuard('DELIVERY_NOTE_READ')],
          loadComponent: () =>
            import('./bons-livraison/bons-livraison.component').then(m => m.BonsLivraisonComponent),
        },
        {
          path: 'proformas',
          canActivate: [permissionGuard('PROFORMA_READ')],
          loadComponent: () =>
            import('./proforma/proforma.component').then(m => m.ProformaComponent),
        },
        {
          path: 'factures',
          canActivate: [permissionGuard('INVOICE_READ')],
          loadComponent: () =>
            import('./factures/factures.component').then(m => m.FacturesComponent),
        },
        {
          path: 'avoirs-ttc',
          canActivate: [permissionGuard('CREDIT_TTC_READ')],
          loadComponent: () =>
            import('./avoirs-ttc/avoirs-ttc').then(m => m.AvoirsTtc),
        },
        {
          path: 'avoirs-ht',
          canActivate: [permissionGuard('CREDIT_HT_READ')],
          loadComponent: () =>
            import('./avoirs-ht/avoirs-ht').then(m => m.AvoirsHt),
        },
        {
          path: 'gestion-tva',
          canActivate: [permissionGuard('FISCAL_CONFIGURATION_UPDATE')],
          loadComponent: () =>
            import('./gestion-tva/gestion-tva.component').then(m => m.GestionTvaComponent),
        },
        {
          path: 'gestion-recu',
          canActivate: [permissionGuard('PAYMENT_RECEIPT_READ')],
          loadComponent: () =>
            import('./gestion-recu/gestion-recu.component').then(m => m.GestionRecuComponent),
        },
        {
          path: 'gestion-recu/client/:clientId',
          canActivate: [permissionGuard('PAYMENT_RECEIPT_READ')],
          loadComponent: () =>
            import('./gestion-recu/recu-detail/recu-detail.component').then(m => m.RecuDetailComponent),
        },
        {
          path: 'gestion-recu/:id',
          canActivate: [permissionGuard('PAYMENT_RECEIPT_READ')],
          loadComponent: () =>
            import('./gestion-recu/recu-detail/recu-detail.component').then(m => m.RecuDetailComponent),
        },
        {
          path: 'historique-facturation',
          canActivate: [permissionGuard('BILLING_HISTORY_READ')],
          loadComponent: () =>
            import('./historique-facturation/historique-facturation.component').then(m => m.HistoriqueFacturationComponent),
        },
        {
          path: 'tva',
          canActivate: [permissionGuard('VAT_READ')],
          loadComponent: () =>
            import('./tva/tva-declaration.component').then(m => m.TvaDeclarationComponent),
        },
        {
          path: 'main-doeuvre',
          canActivate: [permissionGuard('LABOR_READ')],
          loadComponent: () =>
            import('./main-doeuvre/main-doeuvre.component').then(m => m.MainDoeuvreComponent)
        },
        {
          path: 'admin',
          children: [
            {
              path: 'pdf-templates',
              canActivate: [permissionGuard('PDF_TEMPLATE_READ')],
              loadComponent: () => import('./admin/pdf-templates/pdf-templates.component').then(m => m.PdfTemplatesComponent),
            },
            {
              path: 'email-templates',
              title: "Modèles d'emails & mentions",
              canActivate: [multiRoleGuard(['ROLE_SUPER_AGENT', 'ROLE_MASTER'])],
              loadComponent: () =>
                import('./admin/email-templates/email-templates.component').then(m => m.EmailTemplatesComponent),
            },
            {
              path: 'users',
              canActivate: [multiRoleGuard(['ROLE_SUPER_AGENT', 'ROLE_MASTER'])],
              loadComponent: () =>
                import('./admin/users/users.component').then(m => m.UsersComponent),
            },
            {
              path: 'garages',
              canActivate: [multiRoleGuard(['ROLE_SUPER_AGENT'])],
              loadComponent: () =>
                import('./admin/garages/garages.component').then(m => m.GaragesComponent),
            },
            {
              path: 'history',
              canActivate: [permissionGuard('LOGIN_HISTORY_READ')],
              loadComponent: () =>
                import('./admin/history/history.component').then(m => m.HistoryComponent),
            },
            {
              path: 'activity-logs',
              canActivate: [multiRoleGuard(['ROLE_SUPER_AGENT', 'ROLE_MASTER'])],
              loadComponent: () =>
                import('./admin/activity-logs/activity-logs.component').then(m => m.ActivityLogsComponent),
            },
            {
              path: 'main-doeuvre',
              canActivate: [permissionGuard('LABOR_READ')],
              loadComponent: () =>
                import('./main-doeuvre/main-doeuvre.component').then(m => m.MainDoeuvreComponent),
            },
            {
              path: 'parametres',
              children: [
                { path: '', redirectTo: 'depots', pathMatch: 'full' },
                {
                  path: 'depots',
                  canActivate: [permissionGuard('WAREHOUSE_READ')],
                  loadComponent: () =>
                    import('./parametres/depots/depots.component').then(m => m.DepotsComponent),
                },
                {
                  path: 'categories',
                  canActivate: [permissionGuard('PART_CATEGORY_READ')],
                  loadComponent: () =>
                    import('./parametres/categories/categories.component').then(m => m.CategoriesComponent),
                },
                {
                  path: 'categories-main-doeuvre',
                  canActivate: [permissionGuard('LABOR_CATEGORIES')],
                  loadComponent: () =>
                    import('./parametres/categories-main-doeuvre/categories-main-doeuvre.component').then(m => m.CategoriesMainDoeuvreComponent),
                },
                {
                  path: 'fiche-atelier',
                  canActivate: [permissionGuard('WORKSHOP_CONFIG_READ')],
                  loadComponent: () =>
                    import('./parametres/fiche-atelier/fiche-atelier-config.component').then(m => m.FicheAtelierConfigComponent),
                },
              ],
            },
          ],
        },
        {
          path: 'fiches-atelier',
          canActivate: [permissionGuard('WORKSHOP_SHEET_READ')],
          loadComponent: () =>
            import('./fiches-atelier/fiches-atelier-list/fiches-atelier-list').then(m => m.FichesAtelierList),
        },
        {
          path: 'fiches-atelier/:id',
          canActivate: [permissionGuard('WORKSHOP_SHEET_READ')],
          loadComponent: () =>
            import('./fiches-atelier/fiche-atelier-details/fiche-atelier-details').then(m => m.FicheAtelierDetails),
        },
        {
          path: 'admin/fiches-atelier/new',
          canActivate: [permissionGuard('WORKSHOP_SHEET_CREATE')],
          loadComponent: () =>
            import('./admin/fiches-atelier/fiches-atelier').then(m => m.FichesAtelier),
        },
        {
          path: 'admin/fiches-atelier/new/:rendezVousId',
          canActivate: [permissionGuard('WORKSHOP_SHEET_CREATE')],
          loadComponent: () =>
            import('./admin/fiches-atelier/fiches-atelier').then(m => m.FichesAtelier),
        },
      ],
    },
];
