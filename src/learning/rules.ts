import type { Lesson, Task } from "../../scripts/schema"
import { maxAnswerLength, onlineGrading, type Grade } from "./grade"

export type Attempt = {
  review?: { answer: string; version: string; grade: Grade }
  revision: number
  signature?: string
  answer: string
  marks: string[]
  checked: boolean
  revealed: boolean
  sample: number
}
function signature(task: Task) {
  const conditions = ({ instruction, criteria }: Pick<Task, "instruction" | "criteria">) => [
    instruction,
    criteria.map(({ id, text }) => [id, text]),
  ]
  return JSON.stringify([
    task.kind,
    task.starter,
    conditions(task),
    task.kind === "choice" ? [task.options, task.correct] : null,
    task.kind === "independent" ? conditions(task.alternative) : null,
  ])
}

export function initial(task: Task, alternative = false): Attempt {
  return {
    revision: task.revision,
    signature: signature(task),
    answer: alternative || task.kind === "choice" ? "" : task.starter,
    marks: [],
    checked: false,
    revealed: false,
    sample: 0,
  }
}
export type Attempts = Record<string, Attempt>
export const key = (task: Task, alternative = false) => task.id + (alternative ? ":alternative" : ":main")
export const path = (lesson: Lesson, task?: Task) =>
  "#/lesson/" + lesson.id + (task ? "/task/" + task.id : "")

export function assess(task: Task, attempts: Attempts, steps: Lesson["steps"] = []) {
  const primary = attempts[key(task)] ?? initial(task)
  const alternative = task.kind === "independent" && primary.revealed
  const assignment = task.kind === "independent" && alternative ? task.alternative : task
  const slot = key(task, alternative)
  const stored = attempts[slot] ?? initial(task, alternative)
  const ai = task.kind !== "choice" && onlineGrading()
  const version = ai ? JSON.stringify([
    task.revision,
    task.starter,
    assignment.instruction,
    assignment.criteria.map(({ id, text }) => [id, text]),
    alternative ? [] : steps.map((step) => step.text),
  ]) : ""
  const stale = stored.revision !== task.revision || stored.signature !== signature(task) ||
    (ai && !!stored.review && stored.review.version !== version)
  const attempt = stale
    ? {
        ...initial(task, alternative),
        answer: task.kind === "choice" ? "" : stored.answer,
        revealed: stored.revealed,
      }
    : stored
  const missing = assignment.criteria.filter((c) => !attempt.marks.includes(c.id))
  const unchanged = task.kind === "rewrite" && task.starter.trim() === attempt.answer.trim()
  const grade = ai && attempt.review?.answer === attempt.answer ? attempt.review.grade : undefined
  const invalidAnswer = !attempt.answer.trim()
    ? "Напишите ответ."
    : unchanged
      ? "Измените исходный запрос перед проверкой."
      : ai && [...attempt.answer].length > maxAnswerLength
        ? "Сократите ответ до " + maxAnswerLength + " символов."
        : ""
  const valid =
    task.kind === "choice"
      ? attempt.answer === String(task.correct)
      : !invalidAnswer && (ai ? grade?.passed === true : !missing.length)
  return {
    attempt,
    ai,
    version,
    grade,
    invalidAnswer,
    unchanged,
    slot,
    stale,
    primary,
    assignment,
    alternative,
    missing,
    passed: attempt.checked && valid,
  }
}

export type Action =
  | { type: "grade"; version: string; grade: Grade }
  | { type: "answer"; text: string }
  | { type: "toggle"; id: string }
  | { type: "sample"; index: number }
  | { type: "check" | "reveal" }

export function change(attempt: Attempt, action: Action): Attempt {
  switch (action.type) {
    case "grade":
      return {
        ...attempt,
        review: { answer: attempt.answer, version: action.version, grade: action.grade },
        marks: [],
        checked: true,
      }
    case "answer":
      return { ...attempt, answer: action.text, review: undefined, marks: [], checked: false }
    case "toggle": {
      const marks = attempt.marks.includes(action.id)
        ? attempt.marks.filter((id) => id !== action.id)
        : [...attempt.marks, action.id]
      return { ...attempt, review: undefined, marks, checked: false }
    }
    case "sample":
      return { ...attempt, sample: action.index }
    case "check":
      return { ...attempt, checked: true }
    case "reveal":
      return { ...attempt, revealed: true }
  }
}

export function overview(lessons: Lesson[], attempts: Attempts, last: string) {
  const rows = lessons.map((lesson, index) => {
    const tasks = lesson.tasks.map((task) => ({
      task,
      href: path(lesson, task),
      passed: assess(task, attempts, lesson.steps).passed,
    }))
    const total = tasks.filter((t) => t.passed).length
    return { lesson, number: index + 1, tasks, total, done: total === tasks.length, href: path(lesson) }
  })
  const count = rows.filter((row) => row.done).length
  const current = rows.find((row) => row.href === last || row.tasks.some((task) => task.href === last))
  const start = current ? rows.indexOf(current) : 0
  const pending = [...rows.slice(start), ...rows.slice(0, start)].find((row) => !row.done)
  const next =
    pending === current && current
      ? current.tasks.find((task) => !task.passed)!.href
      : (pending?.href ?? "#/progress")
  const completed = current?.done || current?.tasks.some((task) => task.href === last && task.passed)
  const resume = !pending || completed ? next : current ? last : rows[0].href
  const suggested = rows.find((row) => row.href === resume || row.tasks.some((task) => task.href === resume))
  return { rows, count, next, resume, suggested, current }
}
export type Overview = ReturnType<typeof overview>
