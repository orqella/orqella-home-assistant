import test from "node:test";
import assert from "node:assert/strict";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
test("dashboard opens independently of optional API and Voice setup", async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:360,height:700}});
  page.setDefaultTimeout(3500);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(() => {
    window.calls = [];
    window.orqella = {
      ready(fn) { fn({node:{name:"Studio"},module:{granted_permissions:["node.proxy:homeassistant","app.open"]}}); },
      async call(method) {
        calls.push(method);
        if (method === "backend.request") throw new Error("Voice unavailable");
        return {ok:true};
      },
    };
  });
  await page.goto(new URL("../ui/settings.html", import.meta.url).href);
  assert.match(await page.locator("#target").innerText(), /Studio/);
  assert.deepEqual(await page.evaluate(() => calls), ["proxy.status"]);
  await page.click("#optional summary");
  await page.getByText("Voice unavailable").waitFor();
  assert.match(await page.locator("#proxyStatus").innerText(), /Proxy ready.*sign-in/);
  await page.goto(new URL("../ui/index.html", import.meta.url).href);
  assert.match(await page.locator("#detail").innerText(), /Studio.*sign-in/);
  assert.deepEqual(await page.evaluate(() => calls), ["proxy.status", "app.open"]);
  assert.deepEqual(errors, []);
});
