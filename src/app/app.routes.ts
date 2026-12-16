import { Routes } from '@angular/router';
import { LoginComponent } from './auth/login/login.component';
import { RegisterComponent } from './auth/register/register.component';
import { ForbiddenComponent } from './auth/forbidden/forbidden.component';
import { noAuthGuard } from './core/guards/no-auth.guard';

export const routes: Routes = [
  {
    path: 'document-partage',
    title: 'Télécharger votre document OAS',
    loadComponent: () => import('./public/document-partage.component').then(m => m.DocumentPartageComponent),
  },

  {
    path: 'agent',
    redirectTo: 'app',
    pathMatch: 'prefix',
  },

  {
    path: 'client',
    redirectTo: 'mon-compte',
    pathMatch: 'prefix',
  },

  {
    path: '',
    loadComponent: () => import('./public/layout/public-layout/public-layout').then(m => m.PublicLayout),
    children: [
      {
        path: '', title: 'Accueil',
        loadComponent: () => import('./public/home/home').then(m => m.Home)
      },
      {
        path: 'services', title: 'Services',
        loadComponent: () => import('./public/services/services').then(m => m.Services)
      },
      {
        path: 'services/:slug', title: 'Service',
        loadComponent: () => import('./public/services/service-detail').then(m => m.ServiceDetail)
      },
      {
        path: 'realisations', title: 'Réalisations',
        loadComponent: () => import('./public/realisations/realisations').then(m => m.Realisations)
      },
      {
        path: 'blog', title: 'Blog',
        loadComponent: () => import('./public/blog/blog').then(m => m.Blog)
      },
      {
        path: 'blog/:id', title: 'Article',
        loadComponent: () => import('./public/blog/blog-detail').then(m => m.BlogDetailComponent)
      },
      { path: 'a-propos', title: 'À propos',
        loadComponent: () => import('./public/about/about').then(m => m.About)
      },
      // { path: 'devis', loadComponent: () => import('. /public/devis/devis').then(m => m.Devis) },
      {
        path: 'marketplace', title: 'Marketplace',
        loadComponent: () => import('./public/marketplace/marketplace').then(m => m.Marketplace)
      },
      {
        path: 'contact', title: 'Contact',
        loadComponent: () =>
          import('./public/contact/contact').then(m => m.ContactComponent),
      },
      {
        path: 'rdv', title: 'Prendre rendez-vous',
        loadComponent: () =>
          import('./public/rdv/rdv').then(m => m.RdvComponent),
      },
      {
        path: 'partenaires', title: 'Partenaires',
        loadComponent: () => import('./public/partenaires/partenaires').then(m => m.Partenaires)
      },
      {
        path: 'mentions-legales', title: 'Mentions légales',
        loadComponent: () => import('./public/legal/mentions-legales').then(m => m.MentionsLegalesComponent)
      },
      {
        path: 'confidentialite', title: 'Confidentialité',
        loadComponent: () => import('./public/legal/confidentialite').then(m => m.ConfidentialiteComponent)
      },
      {
        path: 'cookies', title: 'Cookies',
        loadComponent: () => import('./public/legal/cookies').then(m => m.CookiesComponent)
      },
    ]
  },

  {
    path: 'pourajouterlesimages', title: 'Images',
    loadComponent: () =>
      import('./temp-media-upload/temp-media-upload.component').then(m => m.TempMediaUploadComponent),
  },

  {
    path: 'document-viewer/:type/:id', title: 'Document',
    loadComponent: () =>
      import('./shared/document-print/viewer/document-viewer.component').then(m => m.DocumentViewerComponent),
  },

  {
    path: 'proforma-decision',
    loadComponent: () =>
      import('./public/proforma-decision/proforma-decision.component').then(m => m.ProformaDecisionComponent),
  },

  { path: 'login', component: LoginComponent, canActivate: [noAuthGuard] },
  { path: 'register', component: RegisterComponent, canActivate: [noAuthGuard] },
  { path: 'forbidden', component: ForbiddenComponent },

  {
    path: 'mon-compte',
    loadChildren: () => import('./client/client-portal.routes').then(m => m.CLIENT_PORTAL_ROUTES),
  },

  {
    path: 'technicien',
    loadChildren: () => import('./technicien/technicien-portal.routes').then(m => m.TECHNICIEN_PORTAL_ROUTES),
  },

  {
    path: 'app',
    loadChildren: () => import('./agent/agent-portal.routes').then(m => m.AGENT_PORTAL_ROUTES),
  },

  { path: '**', redirectTo: '' },
];
