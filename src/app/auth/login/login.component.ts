import { Component, inject, ChangeDetectorRef, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { form, required, minLength, submit, FormField } from '@angular/forms/signals';
import { LucideUser, LucideLock, LucideEye, LucideEyeOff, LucideCheck, LucideLoader2 } from '@lucide/angular';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormField, RouterLink, LucideUser, LucideLock, LucideEye, LucideEyeOff, LucideCheck, LucideLoader2],
  templateUrl: './login.component.html',
})
export class LoginComponent {
  private cdr = inject(ChangeDetectorRef);
  private router = inject(Router);
  private authService = inject(AuthService);

  readonly loginModel = signal({
    username: '',
    password: '',
  });

  readonly loginForm = form(this.loginModel, (schemaPath) => {
    required(schemaPath.username, { message: 'L\'addresse mail est obligatoire' });
    required(schemaPath.password, { message: 'Le mot de passe est obligatoire' });
    minLength(schemaPath.password, 4, { message: 'Le mot de passe doit contenir au moins 4 caractères' });
  });

  showPassword = false;
  errorMessage = '';

  features = [
    'Suivi des interventions en temps réel',
    'Gestion du stock et des pièces',
    'Facturation automatisée avec TVA',
    'Accès multi-rôles sécurisé',
  ];

  async onSubmit(event: Event): Promise<void> {
    event.preventDefault();

    await submit(this.loginForm, {
      action: async () => {
        this.errorMessage = '';
        this.cdr.markForCheck();

        const response = await firstValueFrom(this.authService.login(this.loginModel())).catch(err => {
          this.errorMessage = err.status === 429
            ? "Trop de tentatives de connexion. Réessayez plus tard."
            : err.error?.message || "Impossible de se connecter.";
          this.cdr.markForCheck();
          return null;
        });

        if (!response) return;

        if (!response.token) {
          this.errorMessage = "Le serveur n’a pas renvoyé de session valide.";
          this.cdr.markForCheck();
          return;
        }

        try {
          const role = response.role;
          let target = '/app/dashboard';

          if (role === 'ROLE_CLIENT') {
            target = '/mon-compte';
          } else if (role === 'ROLE_TECHNICIEN') {
            target = '/technicien';
          }

          if (await this.router.navigateByUrl(target)) return;
          this.errorMessage = "Connexion réussie, mais l’espace de travail n’a pas pu s’ouvrir.";
          this.cdr.markForCheck();
        } catch {
          this.errorMessage = "Connexion réussie, mais l’espace de travail n’a pas pu s’ouvrir.";
          this.cdr.markForCheck();
        }
      },
      onInvalid: () => {
        this.errorMessage = 'Veuillez corriger les champs du formulaire.';
        this.cdr.markForCheck();
      }
    });
  }
}
