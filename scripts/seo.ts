import { basename } from "node:path"
import type { Plugin } from "vite"

export const pages = ["index.html", "site-with-ai.html", "code-with-ai.html", "ai-prompts.html", "free-ai.html", "ai-design.html"]

export function publication(siteUrl = "https://study-int.ru/") {
  if (!siteUrl.trim()) return
  const base = new URL(siteUrl.trim())
  if (
    !["https:", "http:"].includes(base.protocol) ||
    base.username ||
    base.password ||
    /[?#]/.test(base.href)
  )
    throw Error("SITE_URL должен содержать адрес каталога по HTTP или HTTPS без авторизации, параметров и #")
  if (!base.pathname.endsWith("/")) base.pathname += "/"

  const urls = new Map(pages.map((page) => [page, new URL(page === "index.html" ? "./" : page, base).href]))
  const entries = Array.from(
    urls.values(),
    (url) => "  <url><loc>" + url.replaceAll("&", "&amp;") + "</loc></url>",
  )
  const sitemap = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    "</urlset>",
    "",
  ].join("\n")
  const robots =
    base.pathname === "/"
      ? "User-agent: *\nAllow: /\nSitemap: " + new URL("sitemap.xml", base).href + "\n"
      : undefined
  return { urls, sitemap, robots }
}

export function seo(siteUrl?: string): Plugin {
  const site = publication(siteUrl)
  return {
    name: "course-publication",
    apply: "build",
    transformIndexHtml(_, context) {
      const href = site?.urls.get(basename(context.filename))
      if (href) return [{ tag: "link", attrs: { rel: "canonical", href }, injectTo: "head" }]
    },
    generateBundle() {
      if (!site) return
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source: site.sitemap })
      if (site.robots) this.emitFile({ type: "asset", fileName: "robots.txt", source: site.robots })
    },
  }
}
