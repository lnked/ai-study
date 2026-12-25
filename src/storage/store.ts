import { isGrade } from "../learning/grade"
import { key, type Attempt, type Attempts } from "../learning/rules"
import type { Lesson } from "../../scripts/schema"

export const prefix = "ai-study:v1:"
type Backend = Pick<Storage, "getItem" | "setItem" | "removeItem">
function isAttempt(data: Partial<Attempt>): data is Attempt {
  return (
    !!data &&
    Number.isSafeInteger(data.revision) &&
    Number(data.revision) > 0 &&
    (data.signature === undefined || typeof data.signature === "string") &&
    typeof data.answer === "string" &&
    typeof data.checked === "boolean" &&
    typeof data.revealed === "boolean" &&
    Array.isArray(data.marks) &&
    data.marks.every((id) => typeof id === "string") &&
    Number.isInteger(data.sample) &&
    Number(data.sample) >= 0 &&
    Number(data.sample) < 3
  )
}

export function createStore(lessons: Lesson[], backend: () => Backend = () => window.localStorage) {
  const attempts: Attempts = {}
  const slots = new Map<string, number>()
  const blocked = new Set<string>()
  let warning = ""
  function failed() {
    warning = "Хранилище недоступно. Изменения могут исчезнуть после перезагрузки. Скопируйте важные ответы."
  }
  function read(slot: string, revision?: number) {
    try {
      const raw = backend().getItem(prefix + slot)
      if (raw === null) return
      const data = JSON.parse(raw)
      if (data.version === 1) {
        if (slot === "last" && typeof data.value === "string") return data.value
        if (revision && isAttempt(data.value)) {
          const { review } = data.value
          // Older builds may keep the review when the learner edits the answer.
          if (review?.answer !== data.value.answer || !isGrade(review.grade)) delete data.value.review
          attempts[slot] = data.value
          if (data.value.revision <= revision) return
        }
      }
    } catch {
      failed()
    }
    blocked.add(slot)
    warning ||= "Есть несовместимые записи. Изменения в них доступны только до перезагрузки."
  }
  for (const { tasks } of lessons)
    for (const task of tasks) {
      slots.set(key(task), task.revision)
      if (task.kind === "independent") slots.set(key(task, true), task.revision)
    }
  slots.forEach((revision, slot) => read(slot, revision))
  const last = read("last") ?? ""

  return {
    attempts,
    last,
    get warning() {
      return warning
    },
    save(slot: string, value: Attempt | string) {
      if (blocked.has(slot)) return
      try {
        backend().setItem(prefix + slot, JSON.stringify({ version: 1, value }))
      } catch {
        failed()
      }
    },
    clear() {
      warning = ""
      for (const slot of [...slots.keys(), "last"]) {
        try {
          backend().removeItem(prefix + slot)
        } catch {
          warning = "Не удалось полностью очистить хранилище. После перезагрузки данные могут вернуться."
        }
      }
      blocked.clear()
    },
  }
}
