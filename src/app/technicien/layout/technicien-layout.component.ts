import { Component, HostListener, inject, OnDestroy, OnInit } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { TECHNICIEN_PORTAL_PATHS } from '../technicien-portal.paths';
import { PushOptInComponent } from '../../shared/components/push-opt-in/push-opt-in.component';
import { MobileScrollHeaderController } from '../../shared/utils/mobile-scroll-header';

/**
 * Layout minimal du portail technicien, sur le modèle de client-portal/layout/client-layout.
 */
@Component({
  selector: 'app-technicien-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, PushOptInComponent],
  templateUrl: './technicien-layout.component.html',
})
export class TechnicienLayoutComponent implements OnInit, OnDestroy {
  private authService = inject(AuthService);
  private router = inject(Router);
  private routerSub?: Subscription;

  readonly paths = TECHNICIEN_PORTAL_PATHS;
  readonly mobileHeaderScroll = new MobileScrollHeaderController();

  get mobileHeaderHidden(): boolean {
    return this.mobileHeaderScroll.hidden;
  }

  ngOnInit(): void {
    this.routerSub = this.router.events
      .pipe(filter(e => e instanceof NavigationEnd))
      .subscribe(() => this.mobileHeaderScroll.reset());
  }

  ngOnDestroy(): void {
    this.routerSub?.unsubscribe();
  }

  @HostListener('window:scroll')
  onWindowScroll(): void {
    this.mobileHeaderScroll.onWindowScroll();
  }

  get fullName(): string {
    return this.authService.getUsername() ?? '';
  }

  get initials(): string {
    const name = this.fullName;
    return name ? name.slice(0, 2).toUpperCase() : 'TC';
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login'], { replaceUrl: true });
  }
}
