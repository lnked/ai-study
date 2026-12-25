import { describe, expect, it } from "vitest"
import chapters from "../content/guide.json"
import { searchGuide } from "./screens/ProjectGuide"

describe("Справочник", () => {
  it("содержит главы с уникальными адресами и полными ответами", () => {
    expect(chapters.length).toBeGreaterThan(1)
    expect(new Set(chapters.map((c) => c.id)).size).toBe(chapters.length)
    for (const chapter of chapters) {
      expect(chapter.id).toMatch(/^[a-z0-9_-]+$/i)
      expect(chapter.title).toMatch(/\S/)
      expect(chapter.intro).toMatch(/\S/)
      expect(chapter.items.length).toBeGreaterThan(0)
      expect(new Set(chapter.items.map((item) => item.q)).size).toBe(chapter.items.length)
      for (const item of chapter.items) {
        for (const text of [item.q, item.a, item.prompt, item.check]) expect(text).toMatch(/\S/)
        if ("code" in item) expect(item.code).toMatch(/\S/)
      }
    }
  })
  const item = {
    q: "Где заказ?",
    a: "В кабинете",
    prompt: "Покажи отчёт",
    check: "Сверь сумму",
    code: "getOrder()",
  }
  const source = [
    { id: "orders", title: "Заказы", intro: "Покупатель", items: [item] },
    { id: "reports", title: "Аналитика", intro: "Продажи", items: [{ ...item, code: "getReport()" }] },
  ]
  it("ищет по всем главам, объединяет слова и учитывает фразы", () => {
    expect(searchGuide("отчет  СУММУ", source)).toEqual(source)
    expect(searchGuide("«Покажи отчёт»", source)).toEqual(source)
    expect(searchGuide('"отчёт покажи"', source)).toEqual([])
    expect(searchGuide("заказ getOrder()", source)).toEqual([source[0]])
    expect(searchGuide("продажи", source)).toEqual([source[1]])
    expect(searchGuide("   ", source)).toEqual(source)
  })
})
