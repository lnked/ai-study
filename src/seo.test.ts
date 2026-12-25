import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import course from "../content/course.json"
import chapters from "../content/guide.json"
import { pages, publication } from "../scripts/seo"

describe("Публикация курса", () => {
  it("по умолчанию публикует курс на study-int.ru", () => {
    const site = publication()!
    expect(site.urls.get("index.html")).toBe("https://study-int.ru/")
    expect(site.robots).toBe("User-agent: *\nAllow: /\nSitemap: https://study-int.ru/sitemap.xml\n")
    expect(site.sitemap).toContain("<loc>https://study-int.ru/site-with-ai.html</loc>")
  })
  it("при явном пустом адресе отключает публикацию метаданных", () => {
    expect(publication("")).toBeUndefined()
    expect(publication("  ")).toBeUndefined()
  })
  it.each(["https://example.org/", "https://example.org/study", "https://example.org/study/"])(
    "сохраняет каталог %s и включает только публичные страницы",
    (address) => {
      const base = address.replace(/\/$/, "") + "/"
      const site = publication(address)!
      expect(site.urls.get("index.html")).toBe(base)
      for (const page of pages.slice(1)) expect(site.urls.get(page)).toBe(base + page)
      expect(site.sitemap.match(/<loc>/g)).toHaveLength(pages.length)
      for (const url of site.urls.values()) expect(site.sitemap).toContain("<loc>" + url + "</loc>")
      expect(site.sitemap).not.toContain("#")
      if (new URL(base).pathname === "/") expect(site.robots).toContain("Sitemap: " + base + "sitemap.xml")
      else expect(site.robots).toBeUndefined()
    },
  )
  it.each([
    "/study",
    "file:///study",
    "https://example.org/#/",
    "https://example.org/?a=1",
    "https://user@example.org",
  ])("отвергает адрес %s", (address) => expect(() => publication(address)).toThrow())
  it("каждая статья доступна с главной страницы без JavaScript", () => {
    const index = readFileSync("index.html", "utf8")
    for (const article of pages.slice(1)) expect(index).toContain('href="./' + article + '"')
  })
  it.each(pages)("проверяет метаданные, иконку и учебные ссылки в %s", (page) => {
    const html = readFileSync(page, "utf8")
    expect(html).toMatch(/<title>[^<]+<\/title>/)
    expect(html).toMatch(/name="description"\s+content="[^"]+"/)
    for (const icon of ["favicon.ico", "favicon.svg", "apple-touch-icon.png"]) {
      expect(html).toContain('href="./' + icon + '?v=ai"')
      expect(readFileSync("public/" + icon).length).toBeGreaterThan(0)
    }
    expect(html.match(/<h1>/g)).toHaveLength(1)
    if (page === "index.html") return
    expect(html).toContain('id="article-header"')
    const scripts = ['<script type="module" src="./src/article.tsx">']
    if (page === "free-ai.html" || page === "ai-design.html") {
      scripts.push('<script type="module" src="./src/free-ai.ts">')
      for (const [, id] of html.matchAll(/<a href="#([^"]+)"/g)) expect(html).toContain('id="' + id + '"')
      expect(html.match(/<blockquote>/g)).toHaveLength(page === "free-ai.html" ? 7 : 10)
    }
    expect(html.match(/<script[^>]*>/g)).toEqual(scripts)
    const routes = [...html.matchAll(/href="\.\/#\/([^"]+)"/g)]
    expect(routes.length).toBeGreaterThan(0)
    for (const [, route] of routes) {
      const [section, id, kind, task] = route.split("/")
      if (section === "project") expect(chapters.some((c) => c.id === id)).toBe(true)
      else {
        expect(section).toBe("lesson")
        const lesson = course.lessons.find((l) => l.id === id)!
        expect(lesson).toBeDefined()
        if (kind) {
          expect(kind).toBe("task")
          expect(lesson.tasks.some((t) => t.id === task)).toBe(true)
        }
      }
    }
  })
})
