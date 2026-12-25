import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { build, preview } from "vite";
import toolkit from "../content/toolkit.json" with { type: "json" };
import guide from "../content/guide.json" with { type: "json" };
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
    const gradeUrl = base + "api/grade";
    const requests = [];
    const success = { score: 80, passed: true, strengths: ["Цель ясна."], errors: [], hints: [] };
    let reply = { json: success };
    let delay, onRequest;
    await page.route(gradeUrl, async (route) => {
      const request = route.request();
      requests.push(request.postDataJSON());
      const result = reply;
      onRequest?.();
      await delay;
      await route.fulfill(result);
    });
    page.on("request", (req) => {
      if (req.url() === gradeUrl && req.method() === "POST") return;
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
        await page.evaluate(() => {
          const bar = document.querySelector(".bar").getBoundingClientRect();
          return document.documentElement.scrollWidth <= innerWidth &&
            [...document.querySelectorAll("main, main > .home, main > .reader")].every(el => {
              const rect = el.getBoundingClientRect();
              return rect.left === bar.left && rect.right === bar.right;
            });
        }),
        page.url(),
      );
    for (const article of ["ai-prompts.html", "site-with-ai.html", "code-with-ai.html", "ai-design.html", "free-ai.html"]) {
      await page.goto(base + article);
      await page.locator("header .logo").waitFor();
      if (width === 360) await page.locator(".menu-toggle").click();
      await page.locator("#course-nav").waitFor();
      assert.equal(await page.locator("#course-nav a").count(), 7);
      if (["ai-design.html", "free-ai.html"].includes(article))
        assert.equal(await page.locator("#course-nav [aria-current]").getAttribute("href"), "./" + article);
      await fits();
      await page.locator('#course-nav a[href="./#/progress"]').click();
      await page.waitForURL(base + "#/progress");
    }
    await page.goto(base);
    await by("start").waitFor();
    await page.evaluate(() => document.fonts.ready);
    await fits();
    if (process.env.SCREEN_DIR)
      await page.screenshot({ path: join(process.env.SCREEN_DIR, width + ".png"), fullPage: true });
    assert.equal(await page.title(), "Как сделать сайт с ИИ и писать код с нуля — практический курс");
    const question = "Спустило колесо. Что вы ищете на сайте веломастерской?";
    assert.equal(await page.locator("h1").textContent(), "Как сделать свой первый сайт с ИИ");
    await page.getByText(question, { exact: true }).waitFor();
    assert.equal(await by("start").getAttribute("href"), "#/lesson/lesson-01");
    await page.getByText("Замена камеры", { exact: true }).waitFor();
    await page.getByText("500 ₽", { exact: true }).waitFor();
    assert.equal(await by("count").innerText(), "0 из " + course.lessons.length);
    await page.getByRole("progressbar", { name: "Пройдено уроков" }).waitFor();
    assert.equal(await page.locator(".map details").count(), course.modules.length);
    const colors = await page.locator(".map summary").evaluateAll(items =>
      items.map(item => getComputedStyle(item).backgroundColor));
    assert.equal(new Set(colors).size, course.modules.length);
    if (width === 360) {
      const menu = page.locator(".menu-toggle");
      await menu.click();
      await page.locator("#course-nav").waitFor();
      await page.keyboard.press("Escape");
      assert.equal(await menu.getAttribute("aria-expanded"), "false");
      await menu.click();
      await page.locator("#course-nav a").last().focus();
      await page.keyboard.press("Tab");
      assert.equal(await menu.getAttribute("aria-expanded"), "false");
    }
    const beforeStart = await page.evaluate(() => JSON.stringify(localStorage));
    await page.locator('.study-links a[href="#/start"]').click();
    await page.locator(".study-grid a").first().waitFor();
    assert.equal(await page.locator(".study-grid a").count(), 9);
    await page.locator('.study-grid a[href="#/start/first"]').click();
    await page.locator(".word").first().click();
    await page.locator(".definition").waitFor();
    assert.equal(await page.locator(".word").first().evaluate(el => getComputedStyle(el).padding), "0px");
    for (const slug of ["first","terminal","models","rescue","git","app","safe","agents","publish"]) {
      await page.goto(base+"#/start/"+slug);
      await page.locator(".study-part").first().waitFor();
      await page.waitForFunction(s=>document.querySelector(".study")?.dataset.chapter===s,slug);
      await fits();
    }
    await page.goto(base+"#/glossary");
    await page.getByRole("searchbox").fill("API");
    await page.locator(".study-entry").first().locator("summary").click();
    await page.locator(".booking input").check();
    for (let n=0; n<4; n++) await page.locator(".booking button").click();
    assert.match(await page.locator(".booking [role=status]").innerText(), /409/);
    for (const [slug, count] of [["library",40],["projects",9]]) {
      await page.goto(base+"#/"+slug);
      await page.getByRole("heading",{level:1,name:slug==="projects"?"Учебные проекты":"Библиотека промптов"}).waitFor();
      assert.equal(await page.locator(".study-entry").count(),count);
      await page.locator(".study-entry").evaluateAll(nodes=>nodes.forEach(node=>node.open=true));
      await fits();
      await page.getByRole("combobox").selectOption({index:1});
      assert.ok(await page.locator(".study-entry").count() < count);
    }
    await page.goto(base+"#/trainer");
    const draft = page.locator(".coach-draft textarea");
    await draft.fill("Сделай сообщение клиентам");
    reply = {json:{reply:"Уточните дату",points:[10,5,0,0,0,0]}};
    await page.getByText("Проверить промпт",{exact:true}).click();
    await page.getByText("Уточните дату",{exact:true}).waitFor();
    assert.equal(requests.at(-1).kind,"trainer");
    await draft.fill("Сделай сообщение о переезде 12 мая для клиентов");
    reply = {json:{reply:"Хорошо",points:[20,15,20,15,15,15]}};
    await page.getByText("Проверить новую версию").click();
    await page.getByText("В прошлый раз было 15 из 100.").waitFor();
    await fits();
    assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), beforeStart);
    await page.goto(base+"#/lesson/lesson-01");
    await page.getByRole("heading", { name: question }).waitFor();
    await page.locator(".coach summary").first().click();
    await page.getByText("Проверь мой промпт",{exact:true}).click();
    await page.locator(".coach textarea").fill("слово");
    reply={status:422,json:{error:"Уточните задание"}};
    await page.getByText("Спросить наставника").click();
    await page.locator(".coach .error").waitFor();
    await page.getByText("Объясни проще",{exact:true}).click();
    await page.locator(".coach .error").waitFor({state:"detached"});
    reply={json:{reply:"Проверьте цену"}};
    await page.getByText("Спросить наставника").click();
    await page.locator(".coach-reply").waitFor();
    assert.equal(requests.at(-1).kind,"coach");
    await click("step-next");
    await page.locator(".coach-reply").waitFor({state:"detached"});
    requests.length=0;
    reply={json:success};
    await page.goto(base+"#/");
    await by("start").waitFor();
    await click("design-map");
    await page.locator(".design h1").waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator(".pair").count(), 4);
    assert.equal(await page.locator(".snippet button").count(), 10);
    await page.locator(".hero-good summary").click();
    assert.equal(await page.locator(".hero-good details").evaluate(el => el.open), true);
    const install = page.locator(".receipt input");
    await page.locator(".receipt label").click();
    await page.locator(".full-price").waitFor();
    await install.press("Space");
    await page.locator(".base-price").waitFor();
    await page.locator(".design details").evaluateAll(items => items.forEach(item => item.open = true));
    await fits();
    await page.locator("header .logo").click();
    await click("free-map");
    await page.locator(".tips h1").waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.locator(".tips details").evaluateAll(items => items.forEach(item => item.open = true));
    await fits();
    assert.equal(await page.locator(".snippet button").count(), 9);
    await page.evaluate(() => Object.defineProperty(navigator, "clipboard", {
      configurable: true, value: { writeText: async text => { window.tipText = text; } },
    }));
    await page.locator(".snippet button").first().click();
    assert.equal(await page.evaluate(() => window.tipText), await page.locator("blockquote").first().textContent());
    await page.evaluate(() => { navigator.clipboard.writeText = async () => { throw Error("blocked"); }; });
    await page.locator("pre + button").first().click();
    assert.equal(await page.evaluate(() => getSelection().toString()), "ollama run qwen3:0.6b");
    await page.locator("header .logo").click();
    await by("start").waitFor();
    const beforeToolkit = await page.evaluate(() => JSON.stringify(localStorage));
    await click("toolkit-map");
    const cards = by("tool-card");
    await cards.first().waitFor();
    assert.equal(await page.locator("#course-nav").count(), 1);
    assert.deepEqual(await cards.locator("summary").allTextContents(),
      toolkit.flatMap(group => group.items.map(item => item.name)));
    await cards.evaluateAll(items => items.forEach(item => item.open = true));
    await fits();
    const search = page.getByRole("searchbox", { name: "Поиск инструмента" });
    await search.fill("codex CLI");
    assert.equal(await cards.count(), 1);
    await cards.getByText(/Введите codex/).waitFor();
    await search.fill("zzz123нет");
    await page.getByText(/Нет совпадений/).waitFor();
    await page.getByRole("button", { name: "Очистить поиск" }).click();
    assert.equal(await cards.count(), toolkit.flatMap(group => group.items).length);
    for (const part of ["harness", "dialogue", "practice"]) {
      await page.locator('nav a[href="#/toolkit/' + part + '"]').click();
      await page.locator('nav a[aria-current][href="#/toolkit/' + part + '"]').waitFor();
      assert.equal(await page.locator("#course-nav").count(), 1);
      if (part === "dialogue") {
        const goods = page.getByRole("searchbox", { name: "Поиск товара" });
        const result = by("goods-result");
        assert.equal(await result.innerText(), "Ничего не найдено");
        await goods.fill("ча");
        assert.equal(await result.innerText(), "Чай");
        await click("goods-toggle");
        for (const [term, expected] of [["ЧА", "Чай"], ["кофе", "Ничего не найдено"], ["", "Хлеб, Чай, Молоко"]]) {
          await goods.fill(term);
          assert.equal(await result.innerText(), expected);
        }
        await goods.fill("ЧА");
        await click("goods-toggle");
        assert.equal(await result.innerText(), "Ничего не найдено");
        await page.locator(".toolkit summary").click();
      }
      await fits();
    }
    for (const [i, correct] of [1, 0, 1].entries()) {
      const question = page.locator(".toolkit .workbook").nth(i);
      await question.getByRole("radio").nth(1 - correct).check();
      await question.locator(".error").waitFor();
      await question.getByRole("radio").nth(correct).check();
      await question.locator(".success").waitFor();
    }
    await page.locator(".toolkit summary").first().click();
    await page.locator(".toolkit summary").last().click();
    await fits();
    await page.locator('.toolkit a[href="#/lesson/lesson-15"]').waitFor();
    assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), beforeToolkit);
    await page.goto(base + "#/toolkit/absent");
    await page.getByText("Раздел не найден").waitFor();
    await page.goto(base + "#/");
    const projectMap = by("project-map");
    await projectMap.locator("summary").click();
    await fits();
    assert.deepEqual(
      await projectMap.locator("a").evaluateAll(links => links.map(link => link.hash)),
      guide.map(chapter => "#/project/" + chapter.id),
    );
    await projectMap.locator("a").first().click();
    await by("guide-search").waitFor();
    const guideSnapshot = await page.evaluate(() => JSON.stringify(localStorage));
    if (process.env.SCREEN_DIR)
      await page.screenshot({ path: join(process.env.SCREEN_DIR, width + "-guide.png") });
    for (const chapter of guide) {
      const route = "#/project/" + chapter.id;
      if (width === 360) await by("guide-select").selectOption(route);
      else await by("guide-toc").locator('a[href="' + route + '"]').click();
      await page.getByRole("heading", { name: chapter.title, exact: true }).waitFor();
      assert.equal(await by("guide-question").count(), chapter.items.length);
      await by("guide-question").evaluateAll(items => items.forEach(item => item.open = true));
      await fits();
      for (const [i, item] of chapter.items.entries()) {
        const question = by("guide-question").nth(i);
        assert.equal(await question.locator("summary").innerText().then(t => t.trim()), item.q);
        assert.equal(await question.locator(".guide-prompt p").textContent(), item.prompt);
      }
    }
    await by("guide-search").fill("несуществующийпример12345");
    await page.getByText("Найдено вопросов — 0").waitFor();
    await by("guide-search").fill(guide[0].items[0].q);
    assert.equal(await by("guide-question").count(), 1);
    await page.evaluate(() => Object.defineProperty(navigator, "clipboard", {
      configurable: true, value: { writeText: async text => { window.copiedPrompt = text; } }
    }));
    const copyButton = by("guide-copy");
    assert.equal(await copyButton.getAttribute("aria-label"), "Копировать промпт");
    assert.equal(await copyButton.textContent(), "");
    const promptLayout = () => copyButton.evaluate(button => {
      const box = button.parentElement;
      const icon = button.getBoundingClientRect();
      const title = box.querySelector("strong");
      const range = document.createRange();
      range.selectNodeContents(title);
      const paragraph = box.querySelector("p").getBoundingClientRect();
      return {
        position: getComputedStyle(button).position,
        fits: icon.left >= range.getBoundingClientRect().right && icon.bottom <= paragraph.top,
        height: box.offsetHeight,
        textTop: paragraph.top - box.getBoundingClientRect().top,
      };
    });
    const layout = await promptLayout();
    assert.equal(layout.position, "absolute");
    assert.ok(layout.fits);
    await copyButton.press("Enter");
    await page.getByText("Промпт скопирован").waitFor();
    assert.deepEqual(await promptLayout(), layout);
    assert.equal(await page.evaluate(() => window.copiedPrompt), guide[0].items[0].prompt);
    await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
    await click("guide-copy");
    await page.getByText(/Скопировать не удалось/).waitFor();
    assert.deepEqual(await promptLayout(), layout);
    await click("guide-clear");
    await click("guide-prev");
    await click("guide-next");
    assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), guideSnapshot);
    await page.goto(base + "#/project/absent");
    await page.getByText("Глава не найдена").waitFor();
    await page.goto(base + "#/");
    await by("start").waitFor();
    assert.equal(await by("start").innerText(), "Продолжить урок 1");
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
      if (lesson.id === "lesson-04") {
        await page.locator(".word").first().click();
        await page.locator(".definition").waitFor();
      }
      await click("step-next");
      await page.locator(".definition").waitFor({state:"detached"});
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
          // Exercise the form, not semantic grading. A revealed task has a different assignment.
          const response = t.id === "task-02-3"
            ? "В style.css измени только цвет ссылки на тёмно-зелёный. Я проверю diff и переход по ссылке."
            : t.example;
          await answer.fill(response);
          assert.equal(await page.getByRole("checkbox").count(), 0);
          await page.getByText(/отправится в Groq/).waitFor();
          assert.doesNotMatch(await page.locator(".answer").innerText(), /самопроверк/i);
          if (t.id === "task-01-2") {
            await answer.fill(t.starter);
            await click("check");
            await page.getByText(/Измените исходный запрос/).waitFor();
            assert.equal(requests.length, 0);

            await answer.fill("Первый вариант");
            let release;
            delay = new Promise(resolve => { release = resolve; });
            const started = new Promise(resolve => { onRequest = resolve; });
            await click("check");
            await started;
            onRequest = undefined;
            assert.equal(await by("check").isDisabled(), true);
            await answer.fill("Второй вариант");
            release();
            delay = undefined;
            reply = { status: 503, json: { error: "Сервис временно недоступен." } };
            await click("check");
            await page.getByText("Сервис временно недоступен.").waitFor();
            assert.equal(await by("next").count(), 0);
            assert.equal(await answer.inputValue(), "Второй вариант");

            reply = { status: 409, json: { error: "Задание изменилось. Обновите страницу." } };
            await click("check");
            await page.getByText("Задание изменилось. Обновите страницу.").waitFor();
            assert.equal(await by("next").count(), 0);
            await page.reload();
            assert.equal(await answer.inputValue(), "Второй вариант");
            await by("check").waitFor();
            reply = { json: { ...success, strengths: [] } };
            await click("check");
            await page.getByText(/Не удалось получить оценку/).waitFor();
            assert.equal(await by("next").count(), 0);
            reply = { json: { ...success, score: 79, passed: false,
              errors: ["Нет ограничения."], hints: ["Уточните формат."] } };
            await click("check");
            await by("grade").getByText(/79 из 100/).waitFor();
            for (const item of ["Цель ясна.", "Нет ограничения.", "Уточните формат."])
              await by("grade").getByText(item, { exact: true }).waitFor();
            assert.equal(await by("next").count(), 0);
            await answer.fill(response);
            assert.equal(await by("grade").count(), 0);
            reply = { json: success };
          }
          if (t.id === "task-08-2") {
            await click("compare-toggle");
            await click("compare-app");
            await fits();
            await click("compare-toggle");
            assert.equal(await answer.inputValue(), t.example);
            assert.equal(await by("example-3").getAttribute("aria-pressed"), "true");
          }
        }
        await click("check");
        await by("next").waitFor();
        if (t.kind !== "choice") {
          await by("grade").getByText(/80 из 100/).waitFor();
          assert.doesNotMatch(await page.locator(".answer").innerText(), /самопроверк/i);
          const alternative = t.id === "task-02-3";
          const assignment = alternative ? t.alternative : t;
          assert.deepEqual(requests.at(-1), {
            taskId: t.id, alternative, answer: await by("answer").inputValue(),
            version: JSON.stringify([
              t.revision, t.starter, assignment.instruction,
              assignment.criteria.map(c => [c.id, c.text]),
              alternative ? [] : lesson.steps.map(step => step.text),
            ]),
          });
        }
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
    assert.equal(await by("grade").count(), 0);
    await by("check").waitFor();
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
    assert.equal(requests.length, 35);
    assert.ok(requests.every(({ answer }) => !answer.includes("DRAFT_SECRET")));
    await page.close();
    console.log(width, "px: all 45 tasks, persistence, fallback and rollback passed");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server?.close();
  await rm(temp, { recursive: true, force: true });
}
