import { test, expect, type Page } from "@playwright/test";
import { stubWorldStocks } from "./world-stub";

// The pages under /global-markets that read the list of foreign companies.

const HEADERS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
async function visit(page: Page, path: string): Promise<void> {
  // The splash stays up under webdriver (main.tsx) and would take the clicks.
  await page.addInitScript(() => Object.defineProperty(navigator, "webdriver", { get: () => false }));
  await page.route("**/functions/v1/fetch-market", (route) => route.fulfill({ status: 502, headers: HEADERS, json: { success: false } }));
  await page.route("**/rest/v1/world_instruments*", (route) => route.fulfill({ status: 200, headers: HEADERS, json: [] }));
  await stubWorldStocks(page);
  await page.goto(path);
  await page.getByRole("button", { name: "Essential Only" }).click();
}
const companies = (page: Page) => page.getByRole("region", { name: "Companies", exact: true });

test("the screener filters by what is chosen and keeps it in the address", async ({ page }) => {
  await visit(page, "/global-markets/screener");
  await expect(companies(page).getByRole("link", { name: "Apple" })).toBeVisible();
  await page.getByLabel("Country").selectOption("japan");
  await expect(page).toHaveURL(/market=japan/);
  await expect(companies(page).getByRole("link", { name: "Apple" })).toHaveCount(0);
  await page.getByLabel("P/E, to").fill("15");
  await page.getByLabel("P/E, to").press("Enter");
  await expect(page).toHaveURL(/pe_max=15/);
  await expect(companies(page).getByRole("link", { name: "Lasertec" })).toHaveCount(0);
  await expect(companies(page).getByRole("link", { name: "Toyota Motor" })).toBeVisible();
  // The address alone brings the same screen back.
  await page.reload();
  await expect(companies(page).getByRole("link", { name: "Toyota Motor" })).toBeVisible();
  await expect(companies(page).getByRole("link", { name: "Lasertec" })).toHaveCount(0);
});

test("a decimal typed slowly is kept", async ({ page }) => {
  await visit(page, "/global-markets/screener");
  const box = page.getByLabel("Dividend yield, from");
  await box.pressSequentially("0.");
  await expect(page).toHaveURL(/yield_min=0(&|$)/);
  await box.pressSequentially("5");
  await expect(page).toHaveURL(/yield_min=0\.5/);
  await expect(box).toHaveValue("0.5");
});

test("a company outside the hand-picked list has a page of its own", async ({ page }) => {
  await visit(page, "/global-markets/japan/lasertec");
  await expect(page.getByRole("heading", { level: 1, name: /^Lasertec/ })).toBeVisible();
  await expect(page.getByText("₹21,383.00", { exact: true })).toBeVisible();
  await expect(page).toHaveTitle(/Lasertec/);
  await page.getByRole("region", { name: "Similar companies" }).getByRole("link", { name: "Apple" }).first().click();
  await expect(page).toHaveURL(/\/global-markets\/us\/apple$/);
});

test("the market picker keeps the kind of page", async ({ page }) => {
  await visit(page, "/global-markets/movers");
  await page.getByRole("combobox", { name: "Market", exact: true }).selectOption("japan");
  await expect(page).toHaveURL(/\/global-markets\/japan\/movers$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Japan");
  await page.getByRole("link", { name: "Economy", exact: true }).click();
  await expect(page).toHaveURL(/\/global-markets\/japan\/economy$/);
});

test("companies are added to and removed from a comparison", async ({ page }) => {
  await visit(page, "/global-markets/compare-companies?c=AAPL");
  const table = page.getByRole("region", { name: "Companies side by side" });
  await expect(table.getByRole("columnheader", { name: /Apple/ })).toBeVisible();
  await page.getByLabel("Add a company").fill("laser");
  await page.getByRole("button", { name: /Lasertec/ }).click();
  await expect(page).toHaveURL(/c=AAPL(%2C|,)6920\.T/);
  await expect(table.getByRole("columnheader", { name: /Lasertec/ })).toBeVisible();
  await table.getByRole("button", { name: "Remove Apple" }).click();
  await expect(table.getByRole("columnheader", { name: /Apple/ })).toHaveCount(0);
});

test("the results calendar opens on a week and the others are links", async ({ page }) => {
  await visit(page, "/global-markets/results");
  const weeks = page.getByRole("navigation", { name: "Weeks" });
  await expect(weeks.getByRole("link")).toHaveCount(8);
  await weeks.getByRole("link").nth(2).click();
  await expect(page).toHaveURL(/week=\d{4}-\d{2}-\d{2}/);
});

test("an unknown sector, list or country page is not found", async ({ page }) => {
  for (const path of ["/global-markets/sectors/magic", "/global-markets/lists/magic", "/global-markets/atlantis/movers", "/global-markets/crypto/movers"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }), path).toHaveText("No page at this address");
  }
});
