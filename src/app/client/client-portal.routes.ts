import { Routes } from '@angular/router';
import { clientGuard } from '../core/guards/client.guard';
import { clientNoAuthGuard } from '../core/guards/client-no-auth.guard';

export const CLIENT_PORTAL_ROUTES: Routes = [
  { path: 'connexion', redirectTo: '/login', pathMatch: 'full' },
  { path: 'inscription', redirectTo: '/register', pathMatch: 'full' },

  {
    path: '',
    loadComponent: () => import('./layout/client-layout.component').then(m => m.ClientLayoutComponent),
    canActivate: [clientGuard],
    children: [
      { path: '', redirectTo: 'tableau-de-bord', pathMatch: 'full' },
      {
        path: 'tableau-de-bord', title: 'Mon tableau de bord',
        loadComponent: () => import('./dashboard-home/dashboard-home.component').then(m => m.DashboardHomeComponent),
      },
      {
        path: 'vehicules', title: 'Mes véhicules',
        loadComponent: () => import('./vehicules/client-vehicules.component').then(m => m.ClientVehiculesComponent),
      },
      {
        path: 'rendez-vous', title: 'Mes rendez-vous',
        loadComponent: () => import('./rendezvous/client-rendezvous.component').then(m => m.ClientRendezVousComponent),
      },
      {
        path: 'marketplace', title: 'Marketplace',
        loadComponent: () => import('./marketplace/client-marketplace.component').then(m => m.ClientMarketplaceComponent),
      },
      {
        path: 'proformas', title: 'Mes proformas',
        loadComponent: () => import('./proformas/client-proformas.component').then(m => m.ClientProformasComponent),
      },
      {
        path: 'devis', title: 'Mes devis',
        loadComponent: () => import('./devis/client-devis.component').then(m => m.ClientDevisComponent),
      },
      {
        path: 'factures', title: 'Mes factures',
        loadComponent: () => import('./factures/client-factures.component').then(m => m.ClientFacturesComponent),
      },
      {
        path: 'interventions', title: 'Mes interventions',
        loadComponent: () => import('./interventions/client-interventions.component').then(m => m.ClientInterventionsComponent),
      },
      {
        path: 'notifications', title: 'Notifications',
        loadComponent: () => import('./notifications/client-notifications.component').then(m => m.ClientNotificationsComponent),
      },
      {
        path: 'profil', title: 'Mon profil',
        loadComponent: () => import('./profile/client-profile.component').then(m => m.ClientProfileComponent),
      },
      {
        path: 'parametres', title: 'Paramètres',
        loadComponent: () => import('./settings/client-settings.component').then(m => m.ClientSettingsComponent),
      },
    ],
  },
];
