import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";

test("opens a real example and navigates analysis, explorer, quality and settings", async ({
  page,
}) => {
  const uncaught: string[] = [];
  page.on("pageerror", (error) => uncaught.push(error.message));
  await page.goto("/");
  await expect(page.locator(".brand-mark")).toHaveJSProperty(
    "naturalWidth",
    128,
  );
  await expect(page.getByText("Backend online")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Open a dataset" }),
  ).toBeVisible();
  await expect(page.getByText(/Personal Studio|Local workspace/i)).toHaveCount(
    0,
  );
  if (process.env.STUDIO_SCREENSHOTS) {
    await page.screenshot({
      path: fileURLToPath(new URL("../../docs/welcome.png", import.meta.url)),
    });
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Settings" })
      .click();
    await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
    await expect(page.locator("body")).toHaveCSS(
      "background-color",
      "rgb(16, 17, 20)",
    );
    await page.screenshot({
      animations: "disabled",
      path: fileURLToPath(new URL("../../docs/settings.png", import.meta.url)),
    });
    await page.reload();
  }
  await page.getByRole("button", { name: /Open example dataset/ }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await expect(
    page.locator(".metric-card").filter({ hasText: "Duplicate rows" }),
  ).toContainText("8");
  await expect(page.locator(".mini-columns i")).toHaveCount(16);
  if (process.env.STUDIO_SCREENSHOTS) {
    await page.getByRole("button", { name: "Dismiss notification" }).click();
    await page.screenshot({
      path: fileURLToPath(new URL("../../docs/overview.png", import.meta.url)),
    });
  }
  await page.getByRole("button", { name: "Explore Data" }).click();
  await expect(page.getByText("1–100 of 248 rows")).toBeVisible();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByText("101–200 of 248 rows")).toBeVisible();
  await page.getByRole("textbox", { name: "Search rows" }).fill("ORD-1042");
  await expect(page.getByText("1–1 of 1 rows (248 total)")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "ORD-1042", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Inspect unit_price" }).click();
  await expect(
    page
      .getByRole("complementary", { name: "Column inspector" })
      .getByText("Potential outliers", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close inspector" }).click();
  await page.getByRole("button", { name: "Filters" }).click();
  await page.getByRole("button", { name: "Add filter" }).click();
  await page
    .getByRole("combobox", { name: "Column", exact: true })
    .selectOption("unit_price");
  await page.getByLabel("Condition").selectOption("range");
  await page.getByLabel("Minimum").fill("999");
  await page.getByRole("button", { name: "Apply Filters" }).click();
  await expect(
    page.getByText("No rows match the current filters."),
  ).toBeVisible();
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Column Statistics" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Column Statistics" }),
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "Filter statistics" })
    .fill("order_date");
  await page.getByRole("button", { name: "order_date", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Date range (UTC)" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close inspector" }).click();
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Distributions" })
    .click();
  await expect(page.locator(".plot .main-svg").first()).toBeVisible();
  await page
    .getByRole("combobox", { name: "Column", exact: true })
    .selectOption("5");
  await expect(page.getByRole("heading", { name: "Histogram" })).toBeVisible();
  await expect(page.locator(".plot .barlayer path").first()).toBeVisible();
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Data Quality" })
    .click();
  await expect(page.getByText(/8 repeated rows/)).toBeVisible();
  await page.getByRole("button", { name: "Switch to light theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  if (process.env.STUDIO_SCREENSHOTS) {
    await page.screenshot({
      path: fileURLToPath(
        new URL("../../docs/quality-light.png", import.meta.url),
      ),
    });
  }
  await page.getByRole("button", { name: "Commands" }).click();
  await page.getByRole("textbox", { name: "Search commands" }).fill("settings");
  await page.getByRole("button", { name: /Open Settings/ }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await page.getByRole("button", { name: "Close dataset" }).click();
  await expect(
    page.getByRole("heading", { name: "Open a dataset" }),
  ).toBeVisible();
  expect(uncaught).toEqual([]);
});

test("previews, imports and exports user CSV, and reports damaged records", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("Backend online")).toBeVisible();
  const input = page.getByLabel("Select CSV file");
  await input.setInputFiles({
    name: "actual.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("city,amount\nMilan,4\nOslo,9\n"),
  });
  await expect(page.getByRole("dialog").getByText("Milan")).toBeVisible();
  await page.getByRole("button", { name: "Import Dataset" }).click();
  await page.getByRole("button", { name: "Explore Data" }).click();
  await page
    .getByRole("checkbox", { name: "Select row 1", exact: true })
    .check();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export selected rows" }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe("actual-selection.csv");
  const file = await download.createReadStream();
  const parts: Buffer[] = [];
  for await (const part of file) parts.push(Buffer.from(part));
  expect(Buffer.concat(parts).toString()).toBe("city,amount\r\nMilan,4\r\n");
  await input.setInputFiles({
    name: "bad.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("city,amount\nMilan\n"),
  });
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "expected 2",
  );
  await expect(
    page.getByRole("button", { name: "Import Dataset" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByText("1–2 of 2 rows")).toBeVisible();
});

test("switches between English and Russian, persists the language, and translates a CSV error", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("Backend online")).toBeVisible();
  const closeDataset = page.getByRole("button", {
    name: "Close dataset",
    exact: true,
  });
  const welcome = page.getByRole("heading", {
    name: "Open a dataset",
    exact: true,
  });
  await expect(closeDataset.or(welcome)).toBeVisible();
  if (await closeDataset.isVisible()) {
    await closeDataset.click();
    await expect(
      page.getByRole("heading", { name: "Open a dataset" }),
    ).toBeVisible();
  }
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Settings" })
    .click();
  const picker = page.getByRole("combobox", { name: "Language" });
  await expect(picker).toHaveValue("en");
  await picker.selectOption("ru");
  await expect(page.locator("html")).toHaveAttribute("lang", "ru");
  await expect(page).toHaveTitle("Студия датасетов");
  await expect(page.locator(".brand")).toHaveText("Студия датасетов");
  await expect(
    page.getByRole("heading", { name: "Настройки", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Язык" })).toHaveValue("ru");

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "ru");
  await expect(
    page.getByRole("heading", { name: "Открыть датасет", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Открыть пример/ }).click();
  await expect(
    page.getByRole("heading", { name: "Обзор", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".dataset-strip")).toContainText(
    "retail_orders.csv",
  );
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Таблица данных" })
    .click();
  await expect(page.getByText("Строки 1–100 из 248")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "ORD-1042", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Фильтры", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Фильтры по столбцам" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Закрыть диалог" }).click();

  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Распределения" })
    .click();
  await expect(page.locator(".plot .ytitle")).toHaveText("Наблюдения");
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Качество данных" })
    .click();
  await expect(
    page.getByText("Повторных строк после первого вхождения: 8."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Команды", exact: true }).click();
  await page.getByRole("textbox", { name: "Поиск команд" }).fill("настрой");
  await page.getByRole("button", { name: /Открыть настройки/ }).click();
  await expect(
    page.getByRole("heading", { name: "Настройки", exact: true }),
  ).toBeVisible();

  await page.getByLabel("Выберите файл CSV").setInputFiles({
    name: "bad.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("city,amount\nMilan\n"),
  });
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "Строка 2: полей 1, ожидалось 2.",
  );
  await page.getByRole("button", { name: "Отмена", exact: true }).click();
  await page.getByRole("combobox", { name: "Язык" }).selectOption("en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page).toHaveTitle("Dataset Studio");
  await expect(page.locator(".brand")).toHaveText("Dataset Studio");
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Language" })).toHaveValue(
    "en",
  );
  await page
    .getByRole("button", { name: "Close dataset", exact: true })
    .click();
});
