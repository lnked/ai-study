import { afterEach, describe, it, expect, vi } from "vitest"
import { validate, type Course, type Lesson, type Task } from "../scripts/schema"
import { assess, change, initial, key, overview, path, type Attempts } from "./learning/rules"
import { isGrade, requestGrade } from "./learning/grade"
import { createStore, prefix } from "./storage/store"

function lesson(n: number): Lesson {
  const id = "lesson-" + String(n).padStart(2, "0")
  const criteria = Array.from({ length: n === 15 ? 5 : 1 }, (_, i) => ({
    id: "check-" + i,
    text: "Условие " + i,
  }))
  const common = {
    instruction: "Уточните",
    revision: 1,
    hints: ["Как?"],
    starter: "",
    criteria,
    example: "Образец",
  }
  return {
    id,
    title: id,
    moduleId: "first",
    goal: "Проверить",
    steps: [{ title: "Шаг", text: "Текст" }],
    comparisons: ["сайт", "приложение"].map((product) => ({
      weak: "Сделай " + product,
      gap: "Не указана цель",
      risk: "ИИ сам выберет содержание",
      add: "Назовите действие посетителя",
      strong: "Сделай " + product + " для сравнения цен",
      why: "Можно проверить, видны ли цены",
    })),
    tasks: [
      { ...common, id: id + "-1", kind: "choice", options: ["Да", "Нет"], correct: 0 },
      { ...common, id: id + "-2", kind: "rewrite", starter: "Просьба" },
      {
        ...common,
        id: id + "-3",
        kind: "independent",
        alternative: { instruction: "Уточните ещё", criteria },
      },
    ],
  }
}

function fixture(): Course {
  return {
    modules: [{ id: "first", title: "Раздел" }],
    lessons: [lesson(1), lesson(2)],
    examples: [],
    tools: [],
  }
}

describe("Материалы", () => {
  it("отличает черновик от пилота", () => {
    expect(validate(fixture()).lessons).toHaveLength(2)
    expect(() => validate(fixture(), true)).toThrow(/15 уроков/)
  })
  const invalid: [string, (course: Course) => void][] = [
    ["повтор задания", (c) => (c.lessons[1].tasks[0].id = c.lessons[0].tasks[0].id)],
    ["повтор урока", (c) => c.lessons.push(lesson(1))],
    ["битая ссылка", (c) => (c.lessons[0].moduleId = "wrong")],
    ["неизвестный урок", (c) => (c.lessons[1].requires = ["missing"])],
    [
      "цикл",
      (c) => {
        c.lessons[0].requires = ["lesson-02"]
        c.lessons[1].requires = ["lesson-01"]
      },
    ],
    ["нет второго сравнения", (c) => c.lessons[0].comparisons.pop()],
    ["лишнее сравнение", (c) => c.lessons[0].comparisons.push(c.lessons[0].comparisons[0])],
    ["пропущено объяснение", (c) => (c.lessons[0].comparisons[1].why = "  ")],
    ["нет слабого запроса", (c) => (c.lessons[0].comparisons[0].weak = "")],
    ["пустой список", (c) => (c.lessons[0].tasks[2].criteria = [])],
    ["пустой текст", (c) => (c.lessons[0].tasks[2].criteria[0].text = "  ")],
    ["посторонний lessonId", (c) => Object.assign(c.lessons[0].tasks[0], { lessonId: "missing" })],
    ["неизвестный тип", (c) => Object.assign(c.lessons[0].tasks[1], { kind: "unknown" })],
    ["неверный ключ", (c) => Object.assign(c.lessons[0].tasks[0], { correct: 2 })],
    [
      "пропуск в проекте",
      (c) => {
        const p = lesson(15)
        p.tasks[2].criteria.pop()
        c.lessons.push(p)
      },
    ],
  ]
  it.each(invalid)("отклоняет %s", (_, mutate) => {
    const c = fixture()
    mutate(c)
    expect(() => validate(c)).toThrow()
  })
})

function pass(task: Task, text = "Ответ") {
  return {
    ...initial(task),
    answer: task.kind === "choice" ? "0" : text,
    marks: task.criteria.map((c) => c.id),
    checked: true,
  }
}

describe("Оценка", () => {
  const [first, second] = fixture().lessons
  const [choice, rewrite, independent] = first.tasks
  it("проверяет ключ и требует явной проверки", () => {
    for (const answer of ["", "1"])
      expect(assess(choice, { [key(choice)]: { ...pass(choice), answer } }).passed).toBe(false)
    expect(assess(choice, { [key(choice)]: pass(choice) }).passed).toBe(true)
    expect(assess(choice, { [key(choice)]: { ...pass(choice), checked: false } }).passed).toBe(false)
  })
  it("принимает разные формулировки и сбрасывает отметки после правки", () => {
    for (const text of ["Покажи цены", "Сравни стоимость"])
      expect(assess(rewrite, { [key(rewrite)]: pass(rewrite, text) }).passed).toBe(true)
    expect(assess(rewrite, { [key(rewrite)]: pass(rewrite, " ") }).passed).toBe(false)
    const edited = change(pass(rewrite), { type: "answer", text: "цены".repeat(300) })
    expect(edited.checked).toBe(false)
    expect(assess(rewrite, { [key(rewrite)]: change(edited, { type: "check" }) }).missing).toEqual(
      rewrite.criteria,
    )
    expect(change(edited, { type: "sample", index: 1 }).answer).toBe(edited.answer)
  })
  it("требует изменения исходного запроса даже при всех отметках", () => {
    for (const text of [rewrite.starter, " " + rewrite.starter + " "]) {
      expect(assess(rewrite, { [key(rewrite)]: pass(rewrite, text) }).passed).toBe(false)
    }
  })
  it("после решения проверяет только запасной вариант", () => {
    const data = { [key(independent)]: change(pass(independent), { type: "reveal" }) }
    expect(assess(independent, data).passed).toBe(false)
    expect(assess(independent, { ...data, [key(independent, true)]: pass(independent) }).passed).toBe(true)
  })
  it("снимает выбор при смене вариантов или ключа без новой редакции", () => {
    if (choice.kind !== "choice") throw Error("Нужен выбор")
    for (const updated of [
      { ...choice, options: ["А", "Б"] },
      { ...choice, correct: 1 },
    ]) {
      const state = assess(updated, { [key(choice)]: pass(choice) })
      expect(state.stale).toBe(true)
      expect(state.attempt.answer).toBe("")
      expect(state.attempt.checked).toBe(false)
    }
  })
  it("сверяет оба условия самостоятельной работы и сохраняет запасной черновик", () => {
    if (independent.kind !== "independent") throw Error("Нужна самостоятельная работа")
    const data = {
      [key(independent)]: change(pass(independent), { type: "reveal" }),
      [key(independent, true)]: pass(independent, "Запасной ответ"),
    }
    for (const updated of [
      { ...independent, instruction: "Новая задача" },
      { ...independent, alternative: { ...independent.alternative, instruction: "Другая задача" } },
      {
        ...independent,
        alternative: { ...independent.alternative, criteria: [{ id: "check-0", text: "Другой критерий" }] },
      },
    ]) {
      const state = assess(updated, data)
      expect(state.alternative).toBe(true)
      expect(state.passed).toBe(false)
      expect(state.attempt.answer).toBe("Запасной ответ")
      expect(state.attempt.marks).toEqual([])
    }
  })
  it("меняет маршрут по итогам попыток и не удваивает прогресс", () => {
    const data: Attempts = {}
    const lessons = [first, second]
    expect(overview(lessons, data, "").resume).toBe(path(first))
    expect(overview(lessons, data, "#/bad").resume).toBe(path(first))
    const here = path(second, second.tasks[0])
    expect(overview(lessons, data, here).resume).toBe(here)
    data[key(second.tasks[0])] = pass(second.tasks[0])
    expect(overview(lessons, data, here).resume).toBe(path(second, second.tasks[1]))
    for (const t of first.tasks) data[key(t)] = pass(t)
    data[key(choice)] = change(data[key(choice)], { type: "check" })
    expect(overview(lessons, data, path(first)).count).toBe(1)
    for (const t of second.tasks) data[key(t)] = pass(t)
    expect(overview(lessons, data, here).resume).toBe("#/progress")
  })
  it("требует все пять отметок проекта и снимает зачёт", () => {
    const project = lesson(15)
    const data: Attempts = {}
    for (const t of project.tasks) data[key(t)] = pass(t)
    expect(overview([project], data, "").count).toBe(1)
    const third = project.tasks[2]
    for (const criterion of third.criteria) {
      const partial = change(pass(third), { type: "toggle", id: criterion.id })
      data[key(third)] = change(partial, { type: "check" })
      expect(overview([project], data, "").count).toBe(0)
    }
  })
})

describe("Локальные данные", () => {
  const lessons = fixture().lessons
  const [first, second] = lessons[0].tasks
  function memory() {
    const entries = new Map<string, string>()
    const backend = () => ({
      getItem: (k: string) => entries.get(k) ?? null,
      setItem: (k: string, v: string) => entries.set(k, v),
      removeItem: (k: string) => entries.delete(k),
    })
    return { entries, load: () => createStore(lessons, backend) }
  }
  it("восстанавливает место, разделяет ответы, сохраняет текст при смене критериев", () => {
    const { load } = memory()
    const store = load()
    store.save("last", path(lessons[0], second))
    store.save(key(first), pass(first))
    store.save(key(second), pass(second, "Мой текст"))
    const restored = load()
    expect(restored.last).toBe(path(lessons[0], second))
    expect(assess(first, restored.attempts).passed).toBe(true)
    const state = assess({ ...second, revision: 2 }, restored.attempts)
    expect(state.attempt.answer).toBe("Мой текст")
    expect(state.passed).toBe(false)
    expect(state.attempt.marks).toEqual([])
  })
  it("снимает зачёт при правке текста критерия без смены id и revision", () => {
    const { load } = memory()
    load().save(key(second), pass(second, "Черновик"))
    const updated = { ...second, criteria: second.criteria.map((c) => ({ ...c, text: "Проверить заново" })) }
    const state = assess(updated, load().attempts)
    expect(state.passed).toBe(false)
    expect(state.attempt.marks).toEqual([])
    expect(state.attempt.answer).toBe("Черновик")
    expect(assess(second, load().attempts).passed).toBe(true)
  })
  it("восстанавливает старый текст без подписи и требует новой проверки", () => {
    const { load } = memory()
    load().save(key(second), { ...pass(second, "Старый ответ"), signature: undefined })
    const restored = load()
    const state = assess(second, restored.attempts)
    expect(state.passed).toBe(false)
    expect(state.attempt.answer).toBe("Старый ответ")
    expect(state.attempt.marks).toEqual([])
    restored.save(key(second), pass(second, "Исправлено"))
    expect(assess(second, load().attempts).passed).toBe(true)
  })
  it.each(["{", '{"version":2}', '{"version":1,"value":null}'])(
    "защищает запись %s и соседние данные",
    (raw) => {
      const { load, entries } = memory()
      load().save(key(first), pass(first))
      entries.set(prefix + key(second), raw)
      const restored = load()
      expect(restored.warning).toBeTruthy()
      expect(assess(first, restored.attempts).passed).toBe(true)
      restored.save(key(second), pass(second))
      expect(entries.get(prefix + key(second))).toBe(raw)
    },
  )
  it("при откате не переписывает будущую редакцию и формат", () => {
    const { load, entries } = memory()
    entries.set("ai-study:v2:last", "новое место")
    load().save(key(second), { ...pass(second), revision: 2 })
    load().save(key(second), pass(second))
    expect(load().attempts[key(second)].revision).toBe(2)
    entries.set("go:draft", "текст")
    load().clear()
    expect([...entries.keys()]).toEqual(["ai-study:v2:last", "go:draft"])
  })
  it("сообщает о запрете хранилища", () => {
    const blocked = createStore(lessons, () => {
      throw Error()
    })
    blocked.save("last", "test")
    expect(blocked.warning).toBeTruthy()
  })
})

describe("Проверка письменных ответов", () => {
  const first = lesson(1)
  const [choice, rewrite, independent] = first.tasks
  const grade = { score: 80, passed: true, strengths: ["Ясно"], errors: [], hints: [] }
  const online = () => vi.stubGlobal("location", { protocol: "https:" })
  afterEach(() => { vi.unstubAllGlobals() })

  it("проверяет порог и структуру результата", () => {
    expect(isGrade(grade)).toBe(true)
    const failed = { score: 79, passed: false, strengths: [], errors: ["Ошибка"], hints: ["Исправьте"] }
    expect(isGrade(failed)).toBe(true)
    expect(isGrade({ ...failed, errors: [] })).toBe(false)
    expect(isGrade({ ...failed, hints: [] })).toBe(false)
    expect(isGrade({ ...failed, score: 100 })).toBe(false)
    expect(isGrade({ ...grade, strengths: [] })).toBe(false)
    expect(isGrade(null)).toBe(false)
    expect(isGrade({})).toBe(false)
    for (const bad of [
      { score: 80.5 }, { score: 101 }, { score: 79 }, { passed: false },
      { errors: ["Ошибка"] }, { hints: [true] }, { strengths: ["  "] }, { errors: null },
      { hints: Array(6).fill("Подсказка") }, { hints: ["я".repeat(401)] },
    ]) expect(isGrade({ ...grade, ...bad })).toBe(false)
  })

  it("сохраняет локальный выбор и черновик, требует оценку для каждого варианта и сбрасывает её при правке", () => {
    const data: Attempts = {}
    for (const task of first.tasks) data[key(task)] = pass(task)
    vi.stubGlobal("location", { protocol: "file:" })
    expect(overview([first], data, "").count).toBe(1)
    online()
    expect(assess(choice, data).passed).toBe(true)
    expect(assess(rewrite, data).attempt.answer).toBe("Ответ")
    expect(assess(rewrite, data).passed).toBe(false)
    expect(assess(independent, data).passed).toBe(false)
    const version = assess(rewrite, data, first.steps).version
    const graded = change(pass(rewrite), { type: "grade", grade, version })
    data[key(rewrite)] = graded
    data[key(independent)] = change(pass(independent), { type: "reveal" })
    expect(assess(independent, data).alternative).toBe(true)
    expect(overview([first], data, "").count).toBe(0)
    data[key(independent, true)] = change(pass(independent), {
      type: "grade", grade, version: assess(independent, data, first.steps).version,
    })
    expect(overview([first], data, "").count).toBe(1)
    const updated = { ...first, steps: [{ ...first.steps[0], text: "Новое объяснение" }] }
    expect(overview([updated], data, "").rows[0].tasks.map((t) => t.passed)).toEqual([true, false, true])
    const stale = assess(rewrite, data, updated.steps)
    expect(stale.attempt.answer).toBe("Ответ")
    expect(stale.grade).toBeUndefined()
    expect(overview([first], data, "").count).toBe(1)
    expect(assess({ ...rewrite, revision: 2 }, data, first.steps).grade).toBeUndefined()
    data[key(rewrite)] = change(graded, { type: "answer", text: "Изменено" })
    expect(assess(rewrite, data).grade).toBeUndefined()
    expect(overview([first], data, "").count).toBe(0)
  })

  it("считает символы и блокирует пустой, исходный и слишком длинный текст", () => {
    online()
    for (const text of [" ", rewrite.starter, "а".repeat(3001)])
      expect(assess(rewrite, { [key(rewrite)]: pass(rewrite, text) }).invalidAnswer).toBeTruthy()
    expect(assess(rewrite, { [key(rewrite)]: pass(rewrite, "🍎".repeat(3000)) }).invalidAnswer).toBe("")
  })

  it("при восстановлении отклоняет повреждённую или чужую оценку, сохраняя текст", () => {
    online()
    const slot = key(rewrite)
    const version = assess(rewrite, {}, first.steps).version
    for (const review of [
      { answer: "Ответ", grade },
      { answer: "Прошлый текст", grade, version },
      { answer: "Ответ", grade: { ...grade, score: 79 }, version },
      { answer: "Ответ" },
    ]) {
      const store = createStore([first], () => ({
        getItem: (k) => k === prefix + slot
          ? JSON.stringify({ version: 1, value: { ...pass(rewrite), review } }) : null,
        setItem: () => {},
        removeItem: () => {},
      }))
      expect(store.attempts[slot].answer).toBe("Ответ")
      expect(assess(rewrite, store.attempts, first.steps).passed).toBe(false)
      expect(assess(rewrite, store.attempts, first.steps).grade).toBeUndefined()
    }
  })

  it("не засчитывает сбои и неверный формат API", async () => {
    const fetch = vi.fn()
    vi.stubGlobal("fetch", fetch)
    const check = () => requestGrade(independent.id, true, "Ответ", "version", new AbortController().signal)
    for (const status of [400, 409, 422, 429, 502, 503]) {
      fetch.mockResolvedValueOnce(Response.json({ error: "Ошибка" }, { status }))
      await expect(check()).resolves.toBe("Ошибка")
    }
    for (const response of [Response.json({ passed: true }), new Response("html"), Response.json(grade, { status: 503 })]) {
      fetch.mockResolvedValueOnce(response)
      await expect(check()).rejects.toThrow()
    }
    fetch.mockRejectedValueOnce(Error("network"))
    await expect(check()).rejects.toThrow()
  })
})
