// Run through python tests/verify_pages.py so both servers and all saves are disposable.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("playwright");
const [site, launcher, tmp] = process.argv.slice(2);
const lessons = ["lamp","gate","chain","feedback","selector","loop","latch","edge","shift","counter"];
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem("silicon-lab.wire-boards.v1")));
const active = library => library.boards.find(board => board.id === library.active);

async function moduleIs(page, id) {
  await page.waitForFunction(id => document.querySelector("#wx-module")?.value === id, id);
}

async function choose(page, id) {
  await page.selectOption("#wx-module", id);
  await moduleIs(page, id);
}

async function flip(page, id) {
  await page.locator(`#wx-board [data-node="${id}"] .wx-input-face`).click();
  if (await page.locator("#wx-finish").isVisible()) await page.click("#wx-finish");
  await page.waitForFunction(() => WireBench.evidence().live);
}

async function hosted(page) {
  await page.goto(site);
  await moduleIs(page, "lamp");
  for (const id of lessons) {
    await page.goto(site + "#" + id);
    await moduleIs(page, id);
    await page.reload();
    await moduleIs(page, id);
    assert.equal(active(await stored(page)).graph.lesson, id);
  }
  for (const [file, id] of [["two-gates","feedback"],["latch","latch"],["flip-flop","edge"]]) {
    await page.goto(site + file + ".html");
    await moduleIs(page, id);
    assert.equal(new URL(page.url()).hash, "#" + id);
  }
  await choose(page, "chain");
  await page.click("#wx-transfer > summary");
  const download = page.waitForEvent("download");
  await page.locator("a[download]").click();
  const diagram = await download;
  assert.equal(diagram.suggestedFilename(), "diagram.json");
  assert.deepEqual(await fs.readFile(await diagram.path()), await fs.readFile("diagram.json"));
  const external = new Set();
  async function collect(doc) {
    for (const href of await doc.locator('a[href^="https:"]').evaluateAll(links => links.map(a => a.href))) external.add(href);
  }
  await collect(page);
  await choose(page, "components");
  const component = page.frameLocator('iframe[src^="components.html"]');
  await component.locator("#action").click();
  await component.locator("#notebook").click();
  assert.ok(await component.locator("#layers").isVisible());
  assert.equal(await component.locator("#noteForm").count(), 0);
  await component.locator("#closeLayers").click();
  await collect(component);
  await choose(page, "inverter");
  const inverter = page.frameLocator('iframe[src^="inverter.html"]');
  await inverter.locator("#nextStep").click();
  assert.match(await inverter.locator("#stepNumber").textContent(), /2 of 7/);
  await inverter.locator("#guide").click();
  assert.ok(await inverter.locator("#help").isVisible());
  assert.equal(await inverter.locator("#ask").count(), 0);
  await collect(inverter);
  assert.deepEqual([...external].sort(), [
    "https://app.siliwiz.com/?preset=nmosfet_start", "https://tinytapeout.com/guides/workshop/draw-a-mosfet-faster/",
    "https://tinytapeout.com/siliwiz/inverter/", "https://wokwi.com/projects/346660796151890516",
    "https://wokwi.com/projects/354858054593504257", "https://wokwi.com/projects/442977436543634433",
  ].sort());
  await page.goto(site + "components.html");
  await page.getByRole("link", { name: "Inside an inverter" }).click();
  assert.equal(new URL(page.url()).pathname, "/silicon-lab/inverter.html");
  await page.click("#circuit");
  await page.click("#high");
  assert.match(await page.locator("#out").textContent(), /Low/i);
  await page.getByRole("link", { name: /Wire Explainers|workshop/i }).first().click();
  await page.waitForSelector("#wx-module");
}

async function compactRoutes(page) {
  await page.setViewportSize({width:390, height:844});
  for (const entry of ["", "index.html", "wire-explainers.html"]) {
    for (const [id, file] of [["components","components.html"],["inverter","inverter.html"]]) {
      await page.goto(site + entry + "#chain");
      await moduleIs(page, "chain");
      await page.selectOption("#wx-module", id);
      await page.waitForURL(site + file + "?from=workshop");
      await page.reload();
      await page.getByRole("link", {name:"Back to workshop"}).click();
      await moduleIs(page, "chain");
      assert.equal(page.url(), site + entry + "#chain");
      await page.goto(site + "#" + id);
      await page.waitForURL(site + file);
      await page.getByRole("link", {name:"Open workshop"}).click();
      await page.waitForSelector("#wx-module");
    }
  }
}

async function share(page, browser) {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(site).origin });
  const clean = await browser.newContext();
  const learner = await clean.newPage();
  try {
    for (const id of lessons) {
      await page.goto(site + "?private=teacher#" + id);
      await moduleIs(page, id);
      await page.click("#wx-copy-link");
      const link = new URL(await page.evaluate(() => navigator.clipboard.readText()));
      assert.equal(link.origin, new URL(site).origin);
      assert.ok(["/silicon-lab/","/silicon-lab/index.html","/silicon-lab/wire-explainers.html"].includes(link.pathname));
      assert.equal(link.search, "");
      assert.equal(link.hash, "#" + id);
      await learner.goto(link.href);
      await moduleIs(learner, id);
      const board = active(await stored(learner));
      assert.ok(board.graph.starter);
      assert.deepEqual(board.graph.wires, await learner.evaluate(id => WireWorkshop.starter(id).wires, id));
    }
    await learner.goto(site + "#lamp");
    await moduleIs(learner, "lamp");
    await learner.locator('#wx-board [data-node="s"] .jack').press("Enter");
    await learner.locator('#wx-board [data-node="q"] .jack').press("Enter");
    await flip(learner, "s");
    await flip(learner, "s");
    assert.match(await learner.locator("#wx-objective-heading").textContent(), /demonstrated/i);
    const attempt = active(await stored(learner));
    await learner.goto(site + "#chain");
    await moduleIs(learner, "chain");
    await learner.goto(site + "#lamp");
    await moduleIs(learner, "lamp");
    assert.equal(active(await stored(learner)).id, attempt.id);
    assert.match(await learner.locator("#wx-objective-heading").textContent(), /demonstrated/i);
    await learner.goto(site);
    await learner.locator("#wx-continue").click();
    assert.equal(active(await stored(learner)).id, attempt.id);
  } finally {
    await clean.close();
  }
}

async function local(page) {
  await page.goto(launcher);
  await moduleIs(page, "lamp");
  await choose(page, "components");
  const component = page.frameLocator('iframe[src^="components.html"]');
  await component.locator("#noteDraft").fill("Synthetic release check");
  await component.locator("#saveNote").click();
  await component.getByText("Synthetic release check", {exact:true}).waitFor();
  await component.locator("#savedNotes input").check();
  await component.getByText("1 of 1 resolved").waitFor();
  await choose(page, "inverter");
  const inverter = page.frameLocator('iframe[src^="index.html"]');
  await inverter.locator("#connection[data-live]").waitFor();
  assert.ok(await inverter.locator("#ask").isVisible());
  await inverter.locator("#circuit").click();
  await inverter.locator("#high").click();
  assert.match(await inverter.locator("#out").textContent(), /Low/i);
  await inverter.locator("#question").fill("Test question");
  await inverter.locator("#send").click();
  await inverter.getByText("Demo reply for circuit: Test question", {exact:true}).waitFor();
}

async function compatibility(page) {
  const live = path.join(tmp, "www", "silicon-lab");
  const candidate = path.join(tmp, "candidate");
  const baseline = path.join(tmp, "baseline");
  async function swap(away, into) {
    await page.goto("about:blank");
    await fs.rename(live, away);
    await fs.rename(into, live);
    await page.goto(site + "wire-explainers.html#feedback");
    await moduleIs(page, "feedback");
  }
  await swap(candidate, baseline);
  await page.selectOption("#wx-preset", "worked");
  await flip(page, "b");
  await page.click("#wx-keep");
  await choose(page, "shift");
  await page.selectOption("#wx-preset", "worked");
  await page.evaluate(() => WireBench.unlockFlipflop());
  await choose(page, "feedback");
  const historical = await stored(page);
  assert.equal(active(historical).graph.runs[0].q, 0);
  assert.ok(historical.boards.some(b => b.graph.groups?.length >= 2));
  assert.ok(historical.components[0].inputs.length);

  function preserved(before, after) {
    for (const b of before.boards) {
      const match = after.boards.find(other => other.id === b.id);
      assert.equal(match?.name, b.name);
      assert.deepEqual(match.graph, b.graph);
    }
    assert.deepEqual(after.components, before.components);
  }
  await swap(baseline, candidate);
  preserved(historical, await stored(page));
  await flip(page, "b");
  await flip(page, "c");
  await flip(page, "c");
  await page.click("#wx-keep");
  const newer = await stored(page);
  assert.deepEqual(active(newer).graph.runs.map(run => run.q), [0, 1]);
  await swap(candidate, baseline);
  preserved(newer, await stored(page));
  assert.match(await page.locator("#wx-objective-heading").textContent(), /demonstrated/i);
  await choose(page, "shift");
  assert.ok(await page.locator("#wx-board [data-node^=group]").count() >= 2);
  await swap(baseline, candidate);
  preserved(newer, await stored(page));
  assert.match(await page.locator("#wx-objective-heading").textContent(), /demonstrated/i);

  await choose(page, "lamp");
  await page.locator('#wx-board [data-node="s"] .jack').press("Enter");
  await page.locator('#wx-board [data-node="q"] .jack').press("Enter");
  await flip(page, "s");
  await flip(page, "s");
  const lamp = active(await stored(page));
  assert.match(await page.locator("#wx-objective-heading").textContent(), /demonstrated/i);
  await swap(candidate, baseline);
  await choose(page, "lamp");
  assert.equal(active(await stored(page)).id, lamp.id);
  assert.deepEqual(active(await stored(page)).simulation, lamp.simulation);
  // An older release preserves unknown fields when it saves a rewired board.
  // Freshly loaded code must discard the old trace for that circuit.
  await page.locator('#wx-board [data-edge="q:0"]').press("Enter");
  await page.click("#wx-remove");
  assert.equal(active(await stored(page)).graph.wires.length, 0);
  await swap(baseline, candidate);
  await choose(page, "lamp");
  assert.equal(active(await stored(page)).id, lamp.id);
  assert.equal(active(await stored(page)).graph.wires.length, 0);
  assert.equal(await page.evaluate(() => WireBench.evidence().values.q), null);
  assert.doesNotMatch(await page.locator("#wx-objective-heading").textContent(), /demonstrated/i);
}

async function main() {
  const browser = await chromium.launch(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {});
  try {
    for (const [name, check] of Object.entries({hosted, compactRoutes, local, share, compatibility})) {
      const context = await browser.newContext({reducedMotion:"reduce", viewport:{width:1440,height:960}});
      const page = await context.newPage();
      page.setDefaultTimeout(6500);
      const failures = [];
      page.on("pageerror", error => failures.push(error.message));
      page.on("requestfailed", req => {
        if (req.failure()?.errorText !== "net::ERR_ABORTED") failures.push(req.failure()?.errorText + " " + req.url());
      });
      page.on("response", res => { if (res.status() >= 400) failures.push(res.status() + " " + res.url()); });
      if (name !== "local") page.on("request", req => {
        if (req.url().startsWith("http") && !req.url().startsWith(site)) failures.push("Outside the project: " + req.url());
      });
      try {
        await check(page, browser);
        assert.deepEqual(failures, []);
        console.log("PASS " + name);
      } catch (error) {
        process.exitCode = 1;
        console.error("FAIL " + name, error, failures);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
}
main().catch(error => {console.error(error); process.exitCode = 1;});
