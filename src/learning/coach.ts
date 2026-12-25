import course from "../../content/course.json"
import training from "../../grading/coach.json"

export const { tasks, criteria } = training
export const modes = {
  simple: "Объясни проще",
  example: "Приведи пример",
  why: "Почему это важно?",
  hint: "Дай подсказку",
  start: "Объясни с нуля",
  review: "Проверь мой промпт",
}
type Mode = keyof typeof modes
export type Topic = { lessonId: string; step: number }
export type Review = { reply: string; points: number[] }
export const total = (points: number[]) => points.reduce((sum, n) => sum + n, 0)

export function mentorRequest({ lessonId, step }: Topic, mode: Mode, draft: string) {
  const lesson = course.lessons.find((l) => l.id === lessonId)!
  const current = lesson.steps[step]
  const version = JSON.stringify([lesson.title, lesson.goal, current.title, current.text])
  return { kind: "coach" as const, lessonId, step, mode, version, answer: mode === "review" ? draft : "" }
}

export function trainingRequest(task: number, answer: string) {
  const version = JSON.stringify([tasks[task].brief, criteria.map((c) => [c.label, c.max, c.check])])
  return { kind: "trainer" as const, task, answer, version }
}

type Request = ReturnType<typeof mentorRequest | typeof trainingRequest>

export async function ask(request: Request, signal: AbortSignal): Promise<Review> {
  const response = await fetch("/api/grade", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]),
  })
  const data = await response.json()
  if (!response.ok && typeof data?.error === "string" && data.error.trim()) throw new CoachError(data.error)
  if (response.status !== 200 || typeof data?.reply !== "string" || !data.reply.trim() ||
      [...data.reply].length > 900) throw Error()
  if (request.kind === "coach" && Object.keys(data).length === 1) return { reply: data.reply, points: [] }
  if (request.kind !== "trainer" || Object.keys(data).length !== 2 || !Array.isArray(data.points) ||
      data.points.length !== criteria.length || !criteria.every(({ max }, i) =>
        Number.isInteger(data.points[i]) && data.points[i] >= 0 && data.points[i] <= max)) throw Error()
  return data
}

export class CoachError extends Error {}
