import { afterEach, expect, it, vi } from "vitest"
import { ask, criteria, mentorRequest, total, trainingRequest } from "./coach"

afterEach(() => vi.unstubAllGlobals())

const topic = { lessonId: "lesson-01", step: 0 }
const request = trainingRequest(0, "Напиши короткое сообщение.")
const signal = new AbortController().signal
const review = { reply: "Уточните адрес.", points: criteria.map((item) => item.max) }

it("sends the draft only for an explicit review and identifies the current step", () => {
  const first = mentorRequest(topic, "simple", "черновик")
  expect(first.answer).toBe("")
  expect(first.version).not.toBe(mentorRequest({ ...topic, step: 1 }, "why", "").version)
  expect(mentorRequest(topic, "review", "черновик").answer).toBe("черновик")
})

it("accepts the matching response for each request and totals six scores", async () => {
  const mock = vi.fn().mockResolvedValueOnce(Response.json(review))
    .mockResolvedValueOnce(Response.json({ reply: "Ответ" }))
  vi.stubGlobal("fetch", mock)
  const result = await ask(request, signal)
  expect(result.points).toHaveLength(6)
  expect(total(result.points)).toBe(100)
  expect((await ask(mentorRequest(topic, "hint", ""), signal)).reply).toBe("Ответ")
  expect(mock.mock.calls[0][0]).toBe("/api/grade")
  expect(JSON.parse(mock.mock.calls[0][1].body)).toEqual(request)
})

it("rejects stale, malformed and denied results", async () => {
  for (const data of [{ reply: "Ответ" }, { ...review, points: [100] }, { ...review, reply: " " },
    { ...review, points: [20, 16, 0, 0, 0, 0] }, { ...review, error: "Ошибка" }, { score: 100, passed: true }]) {
    vi.stubGlobal("fetch", async () => Response.json(data))
    await expect(ask(request, signal)).rejects.toThrow()
  }
  vi.stubGlobal("fetch", async () => Response.json({ error: "Лимит" }, { status: 429 }))
  await expect(ask(request, signal)).rejects.toThrow("Лимит")
})
