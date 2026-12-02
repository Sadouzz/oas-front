import { Injectable, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';

/** Titre de l'onglet : « <titre de la route> | OAS », ou le titre par défaut si la route n'en a pas. */
@Injectable({ providedIn: 'root' })
export class AppTitleStrategy extends TitleStrategy {
  static readonly APP_NAME = 'OAS';
  static readonly DEFAULT_TITLE = 'OAS — Gestion Atelier';

  private readonly title = inject(Title);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const pageTitle = this.buildTitle(snapshot);
    this.title.setTitle(pageTitle ? `${pageTitle} | ${AppTitleStrategy.APP_NAME}` : AppTitleStrategy.DEFAULT_TITLE);
  }
}
