export interface ClientEmailTemplateConfig {
  code: string;
  libelle: string;
  eyebrow: string;
  title: string;
  intro: string;
  sectionTitle: string;
  sectionBody: string;
  footerNote: string;
  placeholdersDisponibles: string;
  updatedAt: string;
}

export interface ClientEmailTemplateUpdateRequest {
  eyebrow: string;
  title: string;
  intro: string;
  sectionTitle: string;
  sectionBody: string;
  footerNote: string;
}

export type EmailTemplateCategory = 'ALL' | 'PROFORMA_NOTICE' | 'CLIENT_EMAIL';

export function isProformaNoticeCode(code: string | null | undefined): boolean {
  return !!code && code.toUpperCase().startsWith('PROFORMA_NOTICE_');
}

export function extractPlaceholderTokens(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const matches = raw.match(/\{[a-zA-Z0-9_]+\}/g);
  if (!matches) return [];
  return Array.from(new Set(matches));
}
