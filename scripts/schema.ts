import { z } from "zod"

const text = z.string().regex(/\S/, "Пустой текст")
const id = z.string().regex(/^[A-Za-z0-9_-]+$/, "Некорректный идентификатор")
function unique<T extends { id: string }>(items: T[], ctx: z.RefinementCtx) {
  const seen = new Set<string>()
  items.forEach(({ id }, i) => {
    if (seen.has(id)) ctx.addIssue({ code: "custom", path: [i, "id"], message: "Повтор " + id })
    seen.add(id)
  })
}
const criteria = z.array(z.object({ id, text })).min(1).superRefine(unique)
const assignment = z.object({ instruction: text, criteria })
const task = assignment.strict().extend({
  id,
  revision: z.int().positive(),
  starter: z.string(),
  hints: z.array(text).min(1),
  example: text,
})
const exercise = z
  .discriminatedUnion("kind", [
    task.extend({ kind: z.literal("choice"), options: z.array(text).min(2), correct: z.int().nonnegative() }),
    task.extend({ kind: z.literal("rewrite"), starter: text }),
    task.extend({ kind: z.literal("independent"), alternative: assignment }),
  ])
  .superRefine((item, ctx) => {
    if (item.kind === "choice" && item.correct >= item.options.length)
      ctx.addIssue({ code: "custom", path: ["correct"], message: "Нет такого варианта" })
  })

const named = z.object({ id, title: text })
const comparison = z.object({
  weak: text,
  gap: text,
  risk: text,
  add: text,
  strong: text,
  why: text,
})
const lesson = named.extend({
  moduleId: id,
  goal: text,
  requires: z.array(id).optional(),
  steps: z.array(z.object({ title: text, text })).min(1),
  comparisons: z.array(comparison).length(2),
  tasks: z.array(exercise).length(3),
})
const schema = z.object({
  modules: z.array(named).min(1).superRefine(unique),
  lessons: z.array(lesson).min(1).superRefine(unique),
  examples: z.array(z.object({ prompt: text, result: text, comment: text })),
  tools: z.array(
    z.object({ name: text, url: z.url({ protocol: /^https$/ }), access: text, steps: z.array(text).min(1) }),
  ),
})
export type Course = z.infer<typeof schema>
export type Lesson = Course["lessons"][number]
export type Task = Lesson["tasks"][number]

export function validate(value: unknown, pilot = false) {
  const course = schema.parse(value)
  const { modules, lessons, examples, tools } = course
  const index = new Map(lessons.map((item) => [item.id, item]))
  const active = new Set<string>(),
    done = new Set<string>(),
    tasks = new Set<string>()
  function visit(item: Lesson) {
    if (done.has(item.id)) return
    active.add(item.id)
    for (const dep of item.requires ?? []) {
      const target = index.get(dep)
      if (!target) throw Error(item.id + ".requires — нет урока " + dep)
      if (active.has(dep)) throw Error(item.id + ".requires — цикл через " + dep)
      visit(target)
    }
    active.delete(item.id)
    done.add(item.id)
  }
  for (const item of lessons) {
    if (!modules.some((m) => m.id === item.moduleId))
      throw Error(item.id + ".moduleId — нет модуля " + item.moduleId)
    visit(item)
    item.tasks.forEach((task, i) => {
      if (tasks.has(task.id)) throw Error(item.id + ".tasks — повтор " + task.id)
      tasks.add(task.id)
      if (task.kind !== ["choice", "rewrite", "independent"][i])
        throw Error(item.id + ".tasks — неверный порядок заданий у " + task.id)
    })
    if (item.id === "lesson-15") {
      const project = item.tasks[2]
      if (
        project.kind !== "independent" ||
        project.criteria.length !== 5 ||
        project.alternative.criteria.length !== 5
      )
        throw Error(project.id + " — нужно пять критериев для каждой версии проекта")
    }
  }
  if (index.has("lesson-08") && examples.length !== 3) throw Error("lesson-08 — нужны три примера")
  if (pilot) {
    if (lessons.length !== 15 || tasks.size !== 45) throw Error("Для пилота нужно 15 уроков и 45 заданий")
    for (let i = 1; i <= 15; i++) {
      const key = "lesson-" + String(i).padStart(2, "0")
      if (!index.has(key)) throw Error("Нет урока " + key)
    }
    for (const name of ["Codex", "Claude Code", "Gemini", "Qwen Code", "DeepSeek"]) {
      if (!tools.some((tool) => tool.name === name)) throw Error("tools — нет инструмента " + name)
    }
  }
  return course
}
