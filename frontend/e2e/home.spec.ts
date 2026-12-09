import { expect, test } from "@playwright/test";

test("renders the foundation page", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: "WhatsApp CRM" }),
  ).toBeVisible();
  await expect(
    page.getByText("WhatsApp connection is not configured yet."),
  ).toBeVisible();
});
