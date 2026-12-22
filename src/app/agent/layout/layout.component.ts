import { Component, inject, OnInit, OnDestroy, ChangeDetectorRef, HostListener } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet, NavigationEnd } from '@angular/router';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../core/services/auth.service';
import { AgentNotificationService } from '../../core/services/agent-notification.service';
import { NotificationWsService } from '../../core/services/notification-ws.service';
import { LiveNotificationService } from '../../core/services/live-notification.service';
import { AgentNotification } from '../../shared/models/agent-notification.model';
import { GarageContextService } from '../../core/services/garage-context.service';
import { PushOptInComponent } from '../../shared/components/push-opt-in/push-opt-in.component';
import { MobileScrollHeaderController } from '../../shared/utils/mobile-scroll-header';
import { NAV_ICONS } from './nav-icons';
import { filter, Subscription } from 'rxjs';
import {
  LucideHouse,
  LucideUsers,
  LucideCar,
  LucidePackage,
  LucideReceipt,
  LucideFileText,
  LucideSettings,
  LucideLogOut,
  LucideChevronDown,
  LucideWrench,
  LucideClipboardList,
  LucidePercent,
} from '@lucide/angular';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive, PushOptInComponent],
  templateUrl: './layout.component.html',
})
export class LayoutComponent implements OnInit, OnDestroy {
  private cdr = inject(ChangeDetectorRef);
  private authService = inject(AuthService);
  private notificationService = inject(AgentNotificationService);
  private notificationWsService = inject(NotificationWsService);
  private liveNotificationService = inject(LiveNotificationService);
  private garageContext = inject(GarageContextService);
  private router = inject(Router);
  private routerSub?: Subscription;
  private wsSub?: Subscription;
  private notificationInterval: any;
  private notificationsInitialized = false;
  private totalUnreadNotifications = 0;
  hasMoreNotifications = false;
  private notificationPage = 0;

  readonly icons = NAV_ICONS;
  openSection: string | null = null;
  notificationsOpen = false;
  notifications: AgentNotification[] = [];
  openSubSection: string | null = null;
  currentSubSection: string | null = null;
  
  isSidebarOpen = false;
  readonly mobileHeaderScroll = new MobileScrollHeaderController();
  get mobileHeaderHidden(): boolean {
    return this.mobileHeaderScroll.hidden;
  }
  /** Verrouillée : toujours ouverte. Sinon : icônes seules, ouverte au survol ou au clavier. */
  sidebarLocked = true;
  private sidebarHovered = false;
  private sidebarFocused = false;

  private readonly desktopQuery = window.matchMedia('(min-width: 768px)');
  private readonly onViewportChange = () => {
    this.closeSidebar();
    this.syncSection(this.router.url);
    this.cdr.markForCheck();
  };

  /** Sous-menus en panneaux latéraux (desktop déverrouillé), sinon en accordéon (verrouillé ou mobile). */
  get panelMode(): boolean {
    return this.desktopQuery.matches && !this.sidebarLocked;
  }
  private hoverTimer: number | undefined;
  sectionCaretY = 0;
  subCaretY = 0;

  get isCollapsed(): boolean {
    return !this.sidebarLocked && !this.sidebarHovered && !this.sidebarFocused && !this.isSidebarOpen;
  }

  activeGarageName: string | null = null;
  
  get unreadCount(): number {
    return this.totalUnreadNotifications;
  }

  get notificationSoundEnabled(): boolean { return this.liveNotificationService.soundEnabled; }
  setNotificationSoundEnabled(enabled: boolean): void { this.liveNotificationService.setSoundEnabled(enabled); }

  private readonly routeLabels: Record<string, { label: string; section?: string }> = {
    '/profil': { label: 'Mon profil' },
    '/dashboard': { label: 'Tableau de bord' },
    '/clients': { label: 'Clients' },
    '/vehicules': { label: 'Liste des véhicules', section: 'Véhicules' },
    '/historique-vehicules': { label: 'Historique des véhicules', section: 'Véhicules' },
    '/bons-de-sortie': { label: 'Bon de sortie', section: 'Gestion Stock' },
    '/historique-bs': { label: 'Historique', section: 'Gestion Stock' },
    '/inventaire': { label: 'Inventaire', section: 'PDP' },
    '/seuil-alertes': { label: 'Seuil alertes', section: 'PDP' },
    '/pdp': { label: 'PDP', section: 'Catalogue' },
    '/pdg': { label: 'PDG', section: 'Catalogue' },
    '/pieces-detachees': { label: 'PDP', section: 'Catalogue' },
    '/pieces-generees': { label: 'PDG', section: 'Catalogue' },
    '/historique-pieces': { label: 'Historique', section: 'PDP' },
    '/bons-reception': { label: 'Bon de réception', section: 'Réapprovisionnement' },
    '/fournisseurs': { label: 'Fournisseurs', section: 'Réapprovisionnement' },
    '/factures': { label: 'Facture', section: 'Facture TTC' },
    '/bons-livraison': { label: 'Bon de livraison', section: 'Facture TTC' },
    '/bons-commande': { label: 'BC', section: 'Facture TTC' },
    '/proformas': { label: 'Proforma', section: 'Facture TTC' },
    '/avoirs-ttc': { label: 'Avoir TTC', section: 'Facture TTC' },
    '/notes-prix': { label: 'Note de prix', section: 'Facture HT' },
    // '/devis': { label: 'Devis', section: 'Facture HT' },
    '/devis-previsionnels': { label: 'Devis Prévisionnel', section: 'Facture HT' },
    '/avoirs-ht': { label: 'Avoir note de prix', section: 'Facture HT' },
    '/gestion-tva': { label: 'Configuration fiscale globale' },
    '/tva': { label: 'Gestion TVA' },
    '/gestion-recu': { label: 'Gestion reçu' },
    '/historique-facturation': { label: 'Historique facture HT et TTC' },
    '/main-doeuvre': { label: "Main d'œuvre" },
    '/admin/main-doeuvre': { label: "Main d'œuvre" },
    '/admin/parametres': { label: 'Paramètres', section: 'Administration' },
    '/admin/parametres/depots': { label: 'Dépôts', section: 'Paramètres' },
    '/admin/parametres/categories': { label: 'Catégories de Pièces', section: 'Paramètres' },
    '/admin/parametres/categories-main-doeuvre': { label: "Catégories Main d'œuvre", section: 'Paramètres' },
    '/admin/parametres/fiche-atelier': { label: 'Fiche Atelier', section: 'Paramètres' },
    '/ordres-reparation': { label: 'Ordres de réparation', section: 'Processus de réparation' },
    '/ordres-reparation/nouveau': { label: 'Nouvel ordre de réparation', section: 'Processus de réparation' },
    '/ordres-travail': { label: 'Ordres de travail', section: 'Processus de réparation' },
    '/diagnostics': { label: 'Diagnostic', section: 'Processus de réparation' },
    '/diagnostic': { label: 'Diagnostic', section: 'Processus de réparation' },
    '/techniciens': { label: 'Techniciens', section: 'Processus de réparation' },
    '/rendezvous': { label: 'Rendez-vous' },
    '/admin/users': { label: 'Utilisateurs', section: 'Administration' },
    '/admin/pdf-templates': { label: 'Modèles PDF', section: 'Administration' },
    '/admin/email-templates': { label: "Modèles d'emails & mentions", section: 'Administration' },
    '/admin/history': { label: 'Historique connexions', section: 'Administration' },
    '/admin/activity-logs': { label: "Journal d'activité", section: 'Administration' },
  };

  private getRelativeUrl(url: string): string {
    let rel = url.split('?')[0];
    if (rel.startsWith('/app')) {
      rel = rel.substring('/app'.length);
    } else if (rel.startsWith('/agent')) {
      rel = rel.substring('/agent'.length);
    }
    return rel === '' ? '/' : rel;
  }

  get breadcrumb(): { label: string; link?: string }[] {
    const relUrl = this.getRelativeUrl(this.router.url);
    if (relUrl === '/dashboard' || !this.routeLabels[relUrl]) {
      return [{ label: 'Tableau de bord' }];
    }
    const entry = this.routeLabels[relUrl];
    const crumbs: { label: string; link?: string }[] = [{ label: 'Tableau de bord', link: '/app/dashboard' }];
    if (entry.section) crumbs.push({ label: entry.section });
    crumbs.push({ label: entry.label });
    return crumbs;
  }

  get today(): string {
    return new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  }

  /** Version courte pour mobile / tablette, ex. « lun. 8 déc. ». */
  get todayShort(): string {
    return new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date());
  }

  @HostListener('window:scroll')
  onWindowScroll(): void {
    this.mobileHeaderScroll.onWindowScroll();
  }

  onMainScroll(event: Event): void {
    this.mobileHeaderScroll.onElementScroll(event.target);
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.isSidebarOpen) this.closeSidebar();
    if (this.notificationsOpen) this.notificationsOpen = false;
    if (this.panelMode && this.openSection) {
      // Rend le focus au bouton qui a ouvert le panneau, puis remonte d'un niveau.
      const trigger = document.activeElement?.closest('.oas-subpanel')?.previousElementSibling;
      if (trigger instanceof HTMLElement) trigger.focus();
      if (this.openSubSection) this.openSubSection = null;
      else this.closePanels();
    }
  }

  get fullName(): string {
    return this.authService.getUsername() ?? '';
  }

  get roleLabel(): string {
    const role = this.authService.getRole();
    if (!role) return '';
    const labels: Record<string, string> = {
      'ROLE_SUPER_AGENT': 'Super Agent',
      'ROLE_MASTER': 'Master',
      'ROLE_AGENT': 'Agent',
      'ROLE_CHEF_ATELIER': 'Chef Atelier',
      'ROLE_AGENT_MAGASIN': 'Agent Magasin',
    };
    return labels[role] ?? role;
  }

  get initials(): string {
    const name = this.fullName;
    return name ? name.slice(0, 2).toUpperCase() : 'OA';
  }

  hasPermission(permission: string): boolean {
    return this.authService.hasPermission(permission);
  }

  isSuperAgent(): boolean  { return this.authService.hasRole('ROLE_SUPER_AGENT'); }
  isMaster(): boolean  { return this.authService.hasRole('ROLE_MASTER'); }
  isAgent(): boolean       { return this.authService.hasRole('ROLE_AGENT'); }
  isChefAtelier(): boolean { return this.authService.hasRole('ROLE_CHEF_ATELIER'); }
  isMagasinier(): boolean  { return this.authService.hasRole('ROLE_AGENT_MAGASIN'); }

  ngOnInit() {
    try {
      const saved = localStorage.getItem('oas_sidebar_collapsed');
      if (saved !== null) {
        this.sidebarLocked = saved !== 'true';
      }
    } catch (_) {}
    this.desktopQuery.addEventListener('change', this.onViewportChange);
    this.syncSection(this.router.url);
    this.routerSub = this.router.events
      .pipe(filter(e => e instanceof NavigationEnd))
      .subscribe((e: any) => {
        this.syncSection(e.url);
        // Sur mobile, le tiroir se referme après chaque navigation.
        this.isSidebarOpen = false;
        this.notificationsOpen = false;
        this.mobileHeaderScroll.reset();
      });
      
    this.loadNotifications();
    this.initWebSocketNotifications();

    // Polling de repli espacé (toutes les 60 secondes) si le WebSocket est interrompu
    this.notificationInterval = setInterval(() => {
      if (!this.notificationWsService.active) {
        this.loadNotifications();
      }
    }, 60000);

    this.garageContext.activeGarageId$.subscribe(id => {
      if (id) {
        this.activeGarageName = this.garageContext.getActiveGarageName();
      } else {
        this.activeGarageName = null;
      }
    });
  }

  private initWebSocketNotifications() {
    this.notificationWsService.connect();

    this.wsSub = this.notificationWsService.notifications$.subscribe({
      next: (notif) => {
        if (!notif) return;
        const exists = this.notifications.some(n => n.id === notif.id);
        if (!exists) {
          this.notifications.unshift(notif);
          if (!notif.lu) this.totalUnreadNotifications++;
          this.liveNotificationService.notify(notif);
          this.cdr.markForCheck();
        }
      },
      error: (err) => console.error('Erreur flux notifications WS', err)
    });
  }

  leaveGarage() {
    this.garageContext.leaveGarage();
    this.router.navigate(['/app/dashboard'], { replaceUrl: true });
  }

  ngOnDestroy() {
    if (this.routerSub) this.routerSub.unsubscribe();
    if (this.wsSub) this.wsSub.unsubscribe();
    if (this.notificationInterval) clearInterval(this.notificationInterval);
    window.clearTimeout(this.hoverTimer);
    this.desktopQuery.removeEventListener('change', this.onViewportChange);
    this.notificationWsService.disconnect();
  }

  loadNotifications(page = 0, append = false) {
    this.notificationService.getNotificationPage(page).subscribe({
      next: (result) => {
        const received = result.content || [];
        if (this.notificationsInitialized) {
          const knownIds = new Set(this.notifications.map(notification => notification.id));
          received
            .filter(notification => !knownIds.has(notification.id))
            .forEach(notification => this.liveNotificationService.notify(notification));
        }
        this.notifications = this.mergeNotifications(append ? this.notifications : received, append ? received : this.notifications);
        this.totalUnreadNotifications = result.totalUnread;
        this.hasMoreNotifications = result.hasNext;
        this.notificationPage = result.page;
        this.notificationsInitialized = true;
        this.cdr.markForCheck();
      },
      error: (err) => console.error('Erreur chargement notifications', err)
    });
  }

  loadMoreNotifications(): void { this.loadNotifications(this.notificationPage + 1, true); }

  private mergeNotifications(primary: AgentNotification[], secondary: AgentNotification[]): AgentNotification[] {
    const byId = new Map<number, AgentNotification>();
    [...primary, ...secondary].forEach(notification => {
      const existing = byId.get(notification.id);
      byId.set(notification.id, existing ? { ...notification, lu: existing.lu || notification.lu } : notification);
    });
    return [...byId.values()].sort((a, b) =>
      new Date(b.dateCreation).getTime() - new Date(a.dateCreation).getTime() || b.id - a.id,
    );
  }

  toggleNotifications() {
    this.notificationsOpen = !this.notificationsOpen;
  }

  markAsRead(notification: AgentNotification) {
    if (notification.lu) return;
    this.notificationService.markAsRead(notification.id).subscribe({
      next: () => {
        notification.lu = true;
        this.totalUnreadNotifications = Math.max(0, this.totalUnreadNotifications - 1);
        this.cdr.markForCheck();
      }
    });
  }

  markAllAsRead() {
    this.notificationService.markAllAsRead().subscribe({
      next: () => {
        this.notifications.forEach(n => n.lu = true);
        this.totalUnreadNotifications = 0;
        this.cdr.markForCheck();
      }
    });
  }

  private syncSection(url: string) {
    const relUrl = this.getRelativeUrl(url);
    this.openSubSection = null;
    if (['/fiches-atelier', '/ordres-reparation', '/ordres-travail', '/diagnostics', '/diagnostic', '/techniciens'].some(p => relUrl.startsWith(p))) {
      this.openSection = 'atelier';
    } else if (relUrl.startsWith('/vehicules') || relUrl.startsWith('/historique-vehicules')) {
      this.openSection = 'vehicules';
    } else if (relUrl.startsWith('/pieces-generees') || relUrl.startsWith('/pdg')) {
      this.openSection = 'pieces';
      this.openSubSection = 'pdg';
    } else if (relUrl.startsWith('/pieces-detachees') || relUrl.startsWith('/pdp')) {
      this.openSection = 'pieces';
      const parsed = this.router.parseUrl(url);
      if (parsed.queryParams['type'] === 'PDG') {
        this.openSubSection = 'pdg';
      } else {
        this.openSubSection = 'pdp';
      }
    } else if (['/historique-pieces', '/stock', '/seuil-alertes', '/inventaire'].some(p => relUrl.startsWith(p)) && !relUrl.startsWith('/historique-bs')) {
      this.openSection = 'pieces';
      this.openSubSection = 'pdp';
    } else if (['/bons-de-sortie', '/historique-bs'].some(p => relUrl.startsWith(p))) {
      this.openSection = 'stock';
      this.openSubSection = 'bs';
    } else if (['/bons-reception', '/fournisseurs'].some(p => relUrl.startsWith(p))) {
      this.openSection = 'reappro';
    } else if (relUrl.startsWith('/factures')) {
      this.openSection = 'facture-ttc';
      this.openSubSection = 'facture';
    } else if (relUrl.startsWith('/bons-livraison')) {
      this.openSection = 'facture-ttc';
      this.openSubSection = 'bl';
    } else if (relUrl.startsWith('/bons-commande')) {
      this.openSection = 'facture-ttc';
      this.openSubSection = 'bc';
    } else if (relUrl.startsWith('/proformas')) {
      this.openSection = 'facture-ttc';
      this.openSubSection = 'proforma';
    } else if (relUrl.startsWith('/avoirs-ttc')) {
      this.openSection = 'facture-ttc';
      this.openSubSection = 'avoir-ttc';
    } else if (relUrl.startsWith('/notes-prix') || relUrl.startsWith('/notes-de-prix')) {
      this.openSection = 'facture-ht';
      this.openSubSection = 'note-prix';
    } else if (['/devis', '/devis-previsionnels'].some(p => relUrl.startsWith(p))) {
      this.openSection = 'facture-ht';
      this.openSubSection = 'devis-prev';
    } else if (relUrl.startsWith('/avoirs-ht')) {
      this.openSection = 'facture-ht';
      this.openSubSection = 'avoir-ht';
    } else if (relUrl.startsWith('/gestion-recu')) {
      this.openSection = 'recu';
    } else if (relUrl.startsWith('/gestion-tva')) {
      this.openSection = 'admin';
      this.openSubSection = 'parametres';
    } else if (relUrl.startsWith('/admin/parametres')) {
      this.openSection = 'admin';
      this.openSubSection = 'parametres';
    } else if (relUrl.startsWith('/admin') && !relUrl.startsWith('/admin/main-doeuvre')) {
      this.openSection = 'admin';
    } else {
      this.openSection = null;
    }
    this.currentSubSection = this.openSubSection;
    this.closePanels();
  }

  /** Ferme les panneaux latéraux (sans effet sur l'accordéon). */
  closePanels(): void {
    window.clearTimeout(this.hoverTimer);
    if (!this.panelMode) return;
    this.openSection = null;
    this.openSubSection = null;
  }

  toggleSection(section: string, event: Event) {
    if (this.panelMode) {
      this.openSectionPanel(section, event.currentTarget as HTMLElement);
    } else {
      this.openSection = this.openSection === section ? null : section;
    }
  }

  toggleSubSection(subSection: string, event: Event) {
    if (this.panelMode) {
      this.openSubSectionPanel(subSection, event.currentTarget as HTMLElement);
    } else {
      this.openSubSection = this.openSubSection === subSection ? null : subSection;
    }
  }

  private openSectionPanel(section: string, trigger: HTMLElement): void {
    window.clearTimeout(this.hoverTimer);
    if (this.openSection !== section) this.openSubSection = null;
    this.openSection = section;
    this.sectionCaretY = this.centerY(trigger);
  }

  private openSubSectionPanel(subSection: string, trigger: HTMLElement): void {
    window.clearTimeout(this.hoverTimer);
    this.openSubSection = subSection;
    this.subCaretY = this.centerY(trigger);
  }

  private centerY(element: HTMLElement): number {
    const rect = element.getBoundingClientRect();
    return rect.top + rect.height / 2;
  }

  onNavHover(event: MouseEvent): void {
    if (!this.panelMode) return;
    window.clearTimeout(this.hoverTimer);
    const item = (event.target as HTMLElement).closest<HTMLElement>('a, button');
    if (!item || item.closest('.oas-subpanel-2')) return;
    const { section, sub } = item.dataset;
    // Court délai : on peut rejoindre le panneau en diagonale sans ouvrir l'élément voisin.
    this.hoverTimer = window.setTimeout(() => {
      if (section) this.openSectionPanel(section, item);
      else if (sub) this.openSubSectionPanel(sub, item);
      else if (item.closest('.oas-subpanel')) this.openSubSection = null;
      else this.closePanels();
      this.cdr.markForCheck();
    }, 120);
  }

  toggleSidebar() {
    this.isSidebarOpen = !this.isSidebarOpen;
    if (this.isSidebarOpen) this.syncSection(this.router.url);
  }

  closeSidebar() {
    this.isSidebarOpen = false;
  }

  onSidebarEnter(): void {
    this.sidebarHovered = true;
  }

  onSidebarLeave(): void {
    this.sidebarHovered = false;
    this.closePanels();
  }

  onSidebarFocusIn(event: FocusEvent): void {
    // Un clic souris ne doit pas garder la barre ouverte après la sortie du curseur.
    this.sidebarFocused = (event.target as HTMLElement).matches(':focus-visible');
  }

  onSidebarFocusOut(event: FocusEvent): void {
    if ((event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) return;
    this.sidebarFocused = false;
    this.closePanels();
  }

  toggleSidebarLock(): void {
    this.sidebarLocked = !this.sidebarLocked;
    // Verrouillé : déplie la section courante. Déverrouillé : ferme les panneaux.
    this.syncSection(this.router.url);
    try {
      localStorage.setItem('oas_sidebar_collapsed', String(!this.sidebarLocked));
    } catch (_) {}
  }

  isSectionCurrent(section: string): boolean {
    const relUrl = this.getRelativeUrl(this.router.url);
    switch (section) {
      case 'atelier':
        return ['/fiches-atelier', '/ordres-reparation', '/ordres-travail', '/diagnostics', '/diagnostic', '/techniciens'].some(p => relUrl.startsWith(p));
      case 'vehicules':
        return ['/vehicules', '/historique-vehicules'].some(p => relUrl.startsWith(p));
      case 'pieces':
        return ['/pieces-detachees', '/pieces-generees', '/pdp', '/pdg', '/historique-pieces', '/stock', '/seuil-alertes', '/inventaire'].some(p => relUrl.startsWith(p)) && !relUrl.startsWith('/historique-bs');
      case 'facture-ht':
        return ['/notes-prix', '/notes-de-prix', '/devis', '/devis-previsionnels', '/avoirs-ht'].some(p => relUrl.startsWith(p));
      case 'facture-ttc':
        return ['/factures', '/bons-livraison', '/bons-commande', '/proformas', '/avoirs-ttc'].some(p => relUrl.startsWith(p));
      case 'stock':
        return ['/bons-de-sortie', '/historique-bs'].some(p => relUrl.startsWith(p));
      case 'reappro':
        return ['/bons-reception', '/fournisseurs'].some(p => relUrl.startsWith(p));
      case 'recu':
        return relUrl.startsWith('/gestion-recu');
      case 'admin':
        return (relUrl.startsWith('/admin') && !relUrl.startsWith('/admin/main-doeuvre')) || relUrl.startsWith('/gestion-tva');
      default:
        return false;
    }
  }

  logout(): void {
    this.notificationWsService.disconnect();
    this.authService.logout();
    this.router.navigate(['/login'], { replaceUrl: true });
  }
}
