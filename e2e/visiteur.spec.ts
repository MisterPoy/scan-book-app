import { expect, test, type Page } from "@playwright/test";

const DUNE = {
  isbn: "9782266320481",
  title: "Dune",
  authors: ["Frank Herbert"],
  publisher: "Pocket",
  publishedDate: "2021",
  pageCount: 928,
  series: "Cycle de Dune",
  volume: "1",
  language: "fre",
  categories: ["Science-fiction"],
  description: "Sur Arrakis, planète des sables, la famille Atréides reçoit la charge de l'épice.",
  sources: ["bnf"],
};

const OTHERS = Array.from({ length: 13 }, (_, index) => ({
  isbn: `97800000000${10 + index}`,
  title: `Les Enfants de Dune ${index + 3}`,
  authors: ["Frank Herbert"],
  publisher: "Pocket",
  sources: ["google"],
}));

/** Catalogue simulé et consentement déjà choisi (le bandeau ne gêne pas). */
async function prepare(page: Page) {
  await page.route("**/api/catalog/search", async (route) => {
    const body = route.request().postDataJSON() as { mode: string; isbn?: string };
    const books = body.mode === "isbn" ? [DUNE, ...OTHERS].filter((book) => book.isbn === body.isbn) : [DUNE, ...OTHERS];
    await route.fulfill({ json: { books, providers: {} } });
  });
  await page.route("https://covers.openlibrary.org/**", (route) => route.fulfill({ status: 404, body: "" }));
}

test.beforeEach(async ({ page }) => {
  await prepare(page);
  await page.goto("/");
  const refuse = page.getByRole("button", { name: "Refuser" });
  if (await refuse.isVisible().catch(() => false)) await refuse.click();
});

test("un visiteur cherche un titre, ouvre la fiche puis revient aux résultats", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Tous vos livres, au même endroit." })).toBeVisible();

  const search = page.getByRole("searchbox", { name: /titre, auteur ou ISBN/i });
  await search.fill("  dune ");
  await search.press("Enter");

  await expect(page.getByText("14 résultats")).toBeVisible();
  await expect(page.locator("#search-results li")).toHaveCount(10);
  await page.getByRole("button", { name: /Voir 4 résultats de plus/ }).click();
  await expect(page.locator("#search-results li")).toHaveCount(14);
  await expect(page.getByRole("checkbox")).toHaveCount(0);

  // Chaque ligne a deux boutons : la fiche, et le marque-page des envies.
  const firstResult = page.locator("#search-results li").first();
  await expect(firstResult.getByRole("button", { name: /dans vos envies/ })).toBeVisible();
  await firstResult.getByRole("button").first().click();
  await expect(page).toHaveURL(/\/livre\/9782266320481$/);
  await expect(page.getByRole("heading", { level: 1, name: "Dune" })).toBeVisible();
  await expect(page.getByText("Français")).toBeVisible();
  await expect(page.getByText("tome 1")).toBeVisible();

  await page.getByRole("button", { name: "Résultats" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("#search-results li")).toHaveCount(14);
});

test("un ISBN saisi ouvre directement la fiche, et le Retour du téléphone ramène à l'accueil", async ({ page }) => {
  const search = page.getByRole("searchbox", { name: /titre, auteur ou ISBN/i });
  await search.fill("978-2-266-32048-1");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/livre\/9782266320481$/);
  await expect(page.getByRole("heading", { level: 1, name: "Dune" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Tous vos livres, au même endroit." })).toBeVisible();
});

test("ajouter un livre sans compte ouvre la connexion qui rappelle le livre", async ({ page }) => {
  await page.goto("/livre/9782266320481");
  await page.getByRole("button", { name: "Ajouter à ma collection" }).click();

  const dialog = page.getByRole("dialog", { name: /Ajoutez Dune à votre collection/ });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Créer mon compte et ajouter" }).click();
  await expect(dialog.getByText("Indiquez votre adresse e-mail.")).toBeVisible();
  await expect(dialog.getByLabel(/Nom d'utilisateur/)).toBeFocused();

  await page.goBack();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/livre\/9782266320481$/);
});

test("un ISBN inconnu affiche une page claire avec un retour", async ({ page }) => {
  await page.goto("/livre/9780000000999");
  await expect(page.getByRole("heading", { name: "Livre introuvable" })).toBeVisible();
  await page.getByRole("button", { name: "Retour à l'accueil", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Tous vos livres, au même endroit." })).toBeVisible();
});
