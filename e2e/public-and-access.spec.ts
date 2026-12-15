import { expect, test } from '@playwright/test';

test('le catalogue public filtre les produits par catégorie', async ({ page }) => {
  await page.route('**/api/marketplace/produits', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      status: 200,
      success: true,
      message: 'OK',
      data: [
        { id: 101, nom: 'Porsche Cayenne', description: 'Véhicule contrôlé', prix: 25000000, mediaUrl: null },
        { id: 102, nom: 'Kit moteur diesel', description: 'Pièce reconditionnée', prix: 350000, mediaUrl: null },
        { id: 103, nom: 'Accessoire décoratif', description: 'Accessoire garanti', prix: 25000, mediaUrl: null }
      ]
    })
  }));
  await page.route('https://images.unsplash.com/**', route => route.abort());

  await page.goto('/marketplace');

  const accessoryCard = page.locator('.product-card').filter({ hasText: 'Accessoire décoratif' });
  await expect(accessoryCard).toHaveCount(1);
  await page.getByRole('button', { name: 'Véhicules' }).click();
  await expect(page.locator('.product-card').filter({ hasText: 'Porsche Cayenne' })).toHaveCount(1);
  await expect(page.locator('.product-card').filter({ hasText: 'Accessoire décoratif' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Pièces Détachées' }).click();
  await expect(page.locator('.product-card').filter({ hasText: 'Kit moteur diesel' })).toHaveCount(1);
});

test('une visite sans session est redirigée du portail agent vers la connexion', async ({ page }) => {
  await page.goto('/app/clients');

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByText('Connexion', { exact: true })).toBeVisible();
  await expect(page.getByLabel('E-mail')).toBeVisible();
});
