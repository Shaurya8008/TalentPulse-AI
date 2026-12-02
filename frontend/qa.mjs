import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
  headless: true,
});
const page = await browser.newPage({ reducedMotion: "reduce" });
const base = process.env.APP_URL || "http://127.0.0.1:8064";
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
page.on("response", (r) => {
  if (r.status() >= 400) errors.push(r.status() + " " + r.url());
});
const routes = [
  ["/", "Workforce overview"],
  ["/workforce", "Workforce analytics"],
  ["/retention", "Retention intelligence"],
  ["/forecast", "Performance forecast"],
  ["/studio", "Prediction studio"],
  ["/models", "Model observatory"],
  ["/explain", "Explainability"],
  ["/quality", "Data quality"],
  ["/explorer", "Dataset explorer"],
  ["/settings", "Settings"],
];
await mkdir("../test-results", { recursive: true });
try {
  for (const width of [1440, 1280, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [path, title] of routes) {
      await page.goto(base + path);
      await page
        .getByRole("heading", { name: title, exact: true, level: 1 })
        .waitFor();
      if (path === "/studio")
        await page.getByRole("button", { name: "Run prediction" }).waitFor();
      if (path === "/explain")
        await page
          .getByRole("heading", { name: "Local contributions" })
          .waitFor();
      await page.evaluate(() => document.fonts.ready);
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        "Overflow at " + width + " " + path,
      );
      await page.screenshot({
        path:
          "../test-results/" +
          width +
          "-" +
          (path.slice(1) || "overview") +
          ".png",
      });
    }
    console.log("Checked 10 pages at " + width);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(base + "/studio");
  await page.getByRole("button", { name: "Run prediction" }).click();
  await page.locator(".result-body>strong").first().waitFor();
  const initial = await page.locator(".result-body>strong").first().innerText();
  await page.getByRole("button", { name: "Save comparison baseline" }).click();
  const overtime = page.getByLabel("Overtime", { exact: true });
  await overtime.selectOption(
    (await overtime.inputValue()) === "Yes" ? "No" : "Yes",
  );
  await page.getByRole("button", { name: "Run prediction" }).click();
  await page.getByText(/Baseline risk/).waitFor();
  assert.notEqual(
    await page.locator(".result-body>strong").first().innerText(),
    initial,
  );
  await page.goto(base + "/retention");
  await page.getByRole("button", { name: "Brush selection" }).click();
  const plot = await page.locator(".chart").first().boundingBox();
  await page.mouse.move(
    plot.x + plot.width * 0.11,
    plot.y + plot.height * 0.33,
  );
  await page.mouse.down();
  await page.mouse.move(
    plot.x + plot.width * 0.32,
    plot.y + plot.height * 0.56,
    { steps: 14 },
  );
  await page.mouse.up();
  await page.waitForFunction(() => {
    const n = Number(
      document
        .querySelector(".table-panel header p")
        ?.textContent.split(" ")[0]
        .replaceAll(",", ""),
    );
    return n > 0 && n < 1100;
  });
  await page.getByRole("button", { name: "Reset view" }).click();
  await page.getByText("1,100 matching records").waitFor();
  await page
    .getByLabel("Segment", { exact: true })
    .selectOption("Elevated risk · high performance");
  await page.getByText("89 matching records").waitFor();
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "CSV", exact: true }).click();
  await downloaded;
  await page.locator("tbody .text-link").first().click();
  await page.getByRole("dialog", { name: "Employee profile" }).waitFor();
  await page.keyboard.press("Escape");
  await page.goto(base + "/explorer");
  await page.getByLabel("Search records").fill("EMP200428");
  await page.getByText("1 matching records").waitFor();
  await page.getByRole("button", { name: "Columns", exact: true }).click();
  await page
    .locator(".column-list")
    .getByLabel("Gender", { exact: true })
    .check();
  await page.goto(base + "/workforce");
  await page.getByLabel("Department", { exact: true }).selectOption("Finance");
  assert(
    !(await page.locator(".section-title .mono").innerText()).startsWith(
      "5,500 /",
    ),
  );
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await page.keyboard.press("Control+k");
  await page.getByLabel("Search pages or employees").fill("EMP200428");
  await page.getByRole("button", { name: /EMP200428/ }).click();
  await page.getByRole("dialog", { name: "Employee profile" }).waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Toggle theme" }).click();
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
  assert.deepEqual(errors, []);
  console.log("Browser interactions passed without console or HTTP errors.");
} finally {
  await browser.close();
}
