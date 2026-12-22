import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { build, preview } from "vite";
import course from "../content/course.json" with { type: "json" };

const host = "127.0.0.1";
const port = 5193;
const base = `http://${host}:${port}/`;
const temp = await mkdtemp(join(tmpdir(), "ai-release-"));
const serve = (outDir) => preview({ build: { outDir }, preview: { host, port, strictPort: true } });
let server, browser;
try {
  // Rehearse a release with changed criteria, then switch back on the same origin.
  await build({
    build: { outDir: temp, emptyOutDir: false },
    plugins: [
      {
        name: "next-lesson",
        enforce: "pre",
        transform(source, id) {
          if (!id.endsWith("/content/course.json")) return;
          const next = JSON.parse(source);
          // Deliberately omit the revision bump to exercise the safety check.
          next.lessons[0].tasks[1].criteria[0].text = "Новый критерий";
          return JSON.stringify(next);
        },
      },
    ],
  });
  server = await serve("dist");
  browser = await chromium.launch({ channel: "chrome" });
  const errors = [];
  for (const width of [360, 1280]) {
    const page = await browser.newPage({
      viewport: { width, height: 850 },
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(4500);
    page.on("pageerror", (error) => errors.push(String(error)));
    page.on("request", (req) => {
      if (
        !req.url().startsWith(base) ||
        req.method() !== "GET" ||
        req.url().includes("DRAFT_SECRET")
      )
        errors.push(req.url());
    });
    const by = (id) => page.getByTestId(id);
    const click = (id) => by(id).click();
    const fits = async () =>
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        page.url(),
      );
    await page.goto(base);
    await by("start").waitFor();
    await page.evaluate(() => document.fonts.ready);
    await fits();
    if (process.env.SCREEN_DIR)
      await page.screenshot({ path: join(process.env.SCREEN_DIR, width + ".png"), fullPage: true });
    await click("start");
    for (const lesson of course.lessons) {
      await page.getByRole("heading", { name: lesson.title, exact: true, level: 1 }).waitFor();
      const comparison = page.locator(".comparison-pair");
      for (const [i, button] of ["compare-site", "compare-app"].entries()) {
        await by(button).press("Enter");
        assert.equal(await by(button).getAttribute("aria-pressed"), "true");
        for (const text of Object.values(lesson.comparisons[i])) {
          await comparison.getByText(text, { exact: true }).waitFor();
        }
        await fits();
        if (process.env.SCREEN_DIR && lesson.id === "lesson-01")
          await page.locator(".comparison").screenshot({
            path: join(process.env.SCREEN_DIR, width + "-" + button + ".png"),
          });
      }
      await click("step-next");
      await click("step-back");
      for (const step of lesson.steps.slice(1)) {
        await click("step-next");
        await fits();
      }
      await page.getByText("К заданиям", { exact: true }).click();
      for (const t of lesson.tasks) {
        await page.waitForURL("**/task/" + t.id);
        await click("hint");
        if (t.kind === "choice") {
          const choices = page.getByRole("radio");
          await choices.nth((t.correct + 1) % t.options.length).check();
          await click("check");
          await page.locator(".error").waitFor();
          await choices.nth(t.correct).check();
        } else {
          const answer = by("answer");
          if (t.id === "task-02-3") {
            await click("solution");
            await page.getByText("Запасной вариант", { exact: true }).waitFor();
          }
          if (t.id === "task-08-2") {
            await answer.fill("DRAFT_SECRET <script>throw 1</script>");
            for (let i = 1; i <= 3; i++) {
              await click("example-" + i);
              await page.getByText(course.examples[i - 1].result, { exact: false }).waitFor();
            }
            await page.reload();
            assert.match(await answer.inputValue(), /^DRAFT_SECRET/);
            assert.equal(await by("example-3").getAttribute("aria-pressed"), "true");
            if (process.env.SCREEN_DIR)
              await page.screenshot({
                path: join(process.env.SCREEN_DIR, width + "-trainer.png"),
                fullPage: true,
              });
          }
          await answer.fill(t.example);
          const marks = page.getByRole("checkbox");
          const total = await marks.count();
          if (t.id === "task-15-3") assert.equal(total, 5);
          for (let i = 0; i < total - 1; i++) await marks.nth(i).check();
          await click("check");
          await page.locator(".error").waitFor();
          await marks.last().check();
          if (t.id === "task-08-2") {
            await click("compare-toggle");
            await click("compare-app");
            await fits();
            await click("compare-toggle");
            assert.equal(await answer.inputValue(), t.example);
            assert.equal(await page.locator("input:checked").count(), total);
            assert.equal(await by("example-3").getAttribute("aria-pressed"), "true");
          }
        }
        await click("check");
        await by("next").waitFor();
        await fits();
        await click("next");
      }
    }
    await page.waitForURL("**/#/progress");
    assert.equal(await by("count").innerText(), "15 из 15");
    page.once("dialog", (dialog) => dialog.dismiss());
    await click("reset");
    await page.reload();
    assert.equal(await by("count").innerText(), "15 из 15");
    await page.goto(base + "#/tools");
    for (const tool of course.tools) {
      await page
        .getByText(tool.name, { exact: false })
        .filter({ has: page.locator("span") })
        .and(page.locator("summary"))
        .click();
      await page.locator('a[href="' + tool.url + '"]').waitFor();
      await fits();
    }
    await page.goto(base + "#/lesson/lesson-01/task/task-01-2");
    await by("next").waitFor();
    const saved = await by("answer").inputValue();
    await server.close();
    server = await serve(temp);
    await page.reload();
    await page.getByText("Новый критерий", { exact: true }).waitFor();
    assert.equal(await by("answer").inputValue(), saved);
    await by("check").waitFor();
    await server.close();
    server = await serve("dist");
    await page.reload();
    assert.equal(await by("answer").inputValue(), saved);
    await by("next").waitFor();
    await by("answer").fill("Другая формулировка");
    assert.equal(await page.getByRole("checkbox", { checked: true }).count(), 0);
    await page.goto(base + "#/progress");
    assert.equal(await by("count").innerText(), "14 из 15");
    await page.addInitScript(() =>
      Object.defineProperty(window, "localStorage", {
        get() {
          throw Error("denied");
        },
      }),
    );
    await page.reload();
    await by("warning").waitFor();
    await page.goto(base + "#/lesson/lesson-08/task/task-08-2");
    await by("answer").fill("DRAFT_SECRET");
    await click("example-2");
    assert.equal(await by("answer").inputValue(), "DRAFT_SECRET");
    await page.close();
    console.log(width, "px: all 45 tasks, persistence, fallback and rollback passed");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server?.close();
  await rm(temp, { recursive: true, force: true });
}
