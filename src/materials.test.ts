import { describe, expect, it } from "vitest"
import raw from "../content/course.json"
import guide from "../content/guide.json"
import { validate } from "../scripts/schema"
import { assess, change, initial, key } from "./learning/rules"

const course = validate(raw, true)

// These expectations come from the situations in the lessons, independently of the answer indices.
const answers = [
  /цену замены камеры на первом экране/i,
  /ответ содержит код/i,
  /Лесная, 7/,
  /^style\.css$/,
  /отменить и выбрать bike-demo/i,
  /сохранить файл и обновить/i,
  /^от 700 ₽$/i,
  /нажать и увидеть адрес и график/i,
  /нет прокрутки вбок при 360/i,
  /период аренды/i,
  /сразу при сверке текста/i,
  /исправить перенос и перепроверить/i,
  /после клика в test\.html адрес оканчивается на #prices/i,
  /хранить before\.html и fixed\.html отдельно/i,
  /какие занятия, цены, длительность и расписание/i,
]

describe("Опубликованные учебные материалы", () => {
  for (const [index, lesson] of course.lessons.entries()) {
    it(lesson.id + " — единственный ожидаемый выбор и отдельная запасная попытка", () => {
      const [choice, edit, task] = lesson.tasks
      if (choice.kind !== "choice" || task.kind !== "independent") throw Error(lesson.id)
      const expected = answers[index]
      expect(choice.options.filter(text => expected.test(text))).toHaveLength(1)
      for (const [i, text] of choice.options.entries()) {
        const answer = { ...initial(choice), answer: String(i), checked: true }
        expect(assess(choice, { [key(choice)]: answer }).passed).toBe(expected.test(text))
      }
      expect(edit.example.trim()).not.toBe(edit.starter.trim())
      expect(task.instruction).not.toBe(task.alternative.instruction)
      const original = { ...initial(task), answer: "Текст первой попытки" }
      const state = assess(task, { [key(task)]: change(original, {type:"reveal"}) })
      expect(state.assignment).toEqual(task.alternative)
      expect(state.attempt.answer).toBe("")
      expect(state.passed).toBe(false)
      for (const sample of lesson.comparisons) expect(sample.strong.trim()).not.toBe(sample.weak.trim())
    })
  }

  it("содержит основной инструмент и четыре альтернативы", () => {
    expect(course.tools.map(tool => tool.name).sort()).toEqual(
      ["Claude Code", "Codex", "DeepSeek", "Gemini", "Qwen Code"],
    )
  })

  it("в вопросах про фрагменты кода агент получает сам код", () => {
    for (const id of ["coding", "practice"]) {
      const example = guide.find(chapter => chapter.id === id)!.items[0]
      expect(example.code).toBeTruthy()
      expect(example.prompt).toContain(example.code)
    }
  })
})
