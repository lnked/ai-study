import { useLayoutEffect, useRef, useState } from "react"
import { ArrowLeft, ArrowRight, Columns2, Lightbulb } from "lucide-react"
import type { Course, Task } from "../../scripts/schema"
import { assess, change, type Action, type Attempt, type Attempts } from "../learning/rules"
import { maxAnswerLength, requestGrade, type Grade } from "../learning/grade"
import { PromptComparison } from "./PromptComparison"
import { names, type Row } from "./Dashboard"

type Props = {
  task: Task
  row: Row
  course: Course
  attempts: Attempts
  update: (slot: string, attempt: Attempt) => void
  next: string
}

export function Exercise({ task, row, course, attempts, update, next }: Props) {
  const [hints, show] = useState(0)
  const [comparing, setComparing] = useState(false)
  const { attempt, ai, grade, version, invalidAnswer, slot, primary, stale, missing, alternative, assignment, passed } =
    assess(task, attempts, row.lesson.steps)
  const request = useRef<AbortController | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  useLayoutEffect(() => () => request.current?.abort(), [])
  const send = (action: Action) => update(slot, change(attempt, action))
  const comparison = row.lesson.id === "lesson-08" && task.kind === "rewrite"
  const sample = course.examples[attempt.sample]
  const free = task.kind !== "choice"
  const independent = task.kind === "independent"
  const feedback = passed
    ? free ? "Самопроверка пройдена" : "Верно!"
    : free
      ? invalidAnswer || "Проверьте ещё один пункт — " + missing[0]?.text
      : attempt.answer ? "Попробуйте ещё раз." : "Выберите ответ."

  function edit(text: string) {
    request.current?.abort()
    request.current = null
    setPending(false)
    setError("")
    send({ type: "answer", text })
  }

  async function check() {
    if (!ai) return send({ type: "check" })
    if (request.current) return
    if (invalidAnswer) return setError(invalidAnswer)
    const controller = new AbortController()
    request.current = controller
    setPending(true)
    setError("")
    try {
      const result = await requestGrade(task.id, alternative, attempt.answer, version, controller.signal)
      if (controller.signal.aborted) return
      if (typeof result === "string") setError(result)
      else send({ type: "grade", version, grade: result })
    } catch {
      if (!controller.signal.aborted) setError("Не удалось получить оценку. Попробуйте ещё раз.")
    } finally {
      if (!controller.signal.aborted) {
        request.current = null
        setPending(false)
      }
    }
  }

  return (
    <section className="exercise">
      <div className="exercise-links">
        <a href={row.href} className="back">
          <ArrowLeft /> К разбору · {row.lesson.title}
        </a>
        {row.lesson.comparisons && (
          <button
            className="light"
            data-testid="compare-toggle"
            aria-expanded={comparing}
            onClick={() => setComparing(!comparing)}
          >
            <Columns2 aria-hidden="true" /> {comparing ? "Скрыть сравнение" : "Сравнить промпты"}
          </button>
        )}
      </div>
      {comparing && <PromptComparison lesson={row.lesson} />}
      <div className="eyebrow">
        Урок {row.number} <i /> Задание {row.lesson.tasks.indexOf(task) + 1} из 3
      </div>
      <h1>{names[task.kind]}</h1>
      <div className="split">
        <div className="panel workbook">
          <h2>{alternative ? "Запасной вариант" : "Задание"}</h2>
          <p>{assignment.instruction}</p>
          {task.starter && !alternative && <blockquote>{task.starter}</blockquote>}
          {!alternative && (
            <>
              {task.hints.slice(0, hints).map((hint, i) => (
                <p key={i}>{hint}</p>
              ))}
              {hints < task.hints.length && (
                <button className="light" data-testid="hint" onClick={() => show(hints + 1)}>
                  <Lightbulb />
                  {hints ? "Ещё подсказка" : "Подсказка"}
                </button>
              )}
            </>
          )}
        </div>
        <aside className="panel workbook tinted">
          {comparison ? (
            <>
              <h2>Учебные примеры</h2>
              <div className="actions">
                {course.examples.map((_, i) => (
                  <button
                    key={i}
                    className="light"
                    data-testid={"example-" + (i + 1)}
                    disabled={pending}
                    aria-pressed={i === attempt.sample}
                    onClick={() => send({ type: "sample", index: i })}
                  >
                    Пример {i + 1}
                  </button>
                ))}
              </div>
              <div aria-live="polite">
                <p>
                  <strong>Запрос</strong> · {sample.prompt}
                </p>
                <p>
                  <strong>Готовый результат</strong> · {sample.result}
                </p>
                <p>{sample.comment}</p>
              </div>
            </>
          ) : (
            <>
              <h2>{alternative ? "Исходное задание" : "Цель урока"}</h2>
              <p>{alternative ? task.instruction : row.lesson.goal}</p>
            </>
          )}
          {free &&
            (primary.revealed ? (
              <>
                <h3>Пример решения</h3>
                <p>{task.example}</p>
                {alternative && (
                  <>
                    <p>Для зачёта выполните запасной вариант без образца.</p>
                    {primary.answer && (
                      <details>
                        <summary>Ваш прошлый ответ</summary>
                        <p>{primary.answer}</p>
                      </details>
                    )}
                  </>
                )}
              </>
            ) : (
              !(independent && passed) && (
                <>
                  {independent && (
                    <p>После просмотра решения для зачёта потребуется выполнить другое задание.</p>
                  )}
                  <button
                    className="light"
                    data-testid="solution"
                    disabled={pending}
                    onClick={() => {
                      setError("")
                      send({ type: "reveal" })
                    }}
                  >
                    Посмотреть решение
                  </button>
                </>
              )
            ))}
        </aside>
      </div>
      <div className="panel workbook answer">
        {stale && <p role="alert">Задание обновилось. Проверьте ответ заново.</p>}
        {task.kind === "choice" ? (
          <fieldset>
            <legend>Выберите ответ</legend>
            {task.options.map((option, i) => (
              <label key={i}>
                <input
                  type="radio"
                  name="option"
                  checked={attempt.answer === String(i)}
                  onChange={() => send({ type: "answer", text: String(i) })}
                />
                {option}
              </label>
            ))}
          </fieldset>
        ) : (
          <>
            <h2>
              <label htmlFor="answer">Ваш ответ</label>
            </h2>
            <p className="notice" id="privacy">
              Используйте только учебный текст без персональных данных и ключей. Ответ виден другим
              пользователям этого браузера.
              {ai && ` По кнопке «Проверить с ИИ» ответ отправится в Groq. Лимит — ${maxAnswerLength} символов.`}
            </p>
            <textarea
              id="answer"
              aria-describedby="privacy"
              data-testid="answer"
              rows={6}
              value={attempt.answer}
              spellCheck={false}
              placeholder="Напишите свой вариант…"
              onChange={(e) => edit(e.target.value)}
            />
            {ai ? (
              <>
                <h3>Критерии проверки</h3>
                <ul>{assignment.criteria.map((c) => <li key={c.id}>{c.text}</li>)}</ul>
                <p>Для зачёта нужно набрать не меньше 80 баллов из 100 и исправить все ошибки.</p>
              </>
            ) : (
              <fieldset>
                <legend>Самопроверка</legend>
                <p>Смысл ответа автоматически не проверяется. Отметьте всё, что выполнили.</p>
                {assignment.criteria.map((c) => (
                  <label key={c.id}>
                    <input
                      type="checkbox"
                      checked={attempt.marks.includes(c.id)}
                      onChange={() => send({ type: "toggle", id: c.id })}
                    />
                    {c.text}
                  </label>
                ))}
              </fieldset>
            )}
          </>
        )}
        <div aria-live="polite">
          {error && <p className="error">{error}</p>}
          {ai && grade && !error && !pending && <GradeResult grade={grade} />}
          {!ai && attempt.checked && (
            <p className={passed ? "success" : "error"}>
              {feedback} {!free && attempt.answer && task.example}
            </p>
          )}
        </div>
        {passed ? (
          <a className="button" href={next} data-testid="next">
            {next === "#/progress" ? "Мой прогресс" : "Дальше"} <ArrowRight />
          </a>
        ) : (
          <button data-testid="check" onClick={check} disabled={pending}>
            {pending ? "ИИ проверяет…" : ai ? "Проверить с ИИ" : "Проверить"}
          </button>
        )}
      </div>
    </section>
  )
}

function GradeResult({ grade }: { grade: Grade }) {
  const sections = [
    ["Что получилось", grade.strengths],
    ["Ошибки", grade.errors],
    ["Подсказки", grade.hints],
  ] as const
  return (
    <div data-testid="grade">
      <p className={grade.passed ? "success" : "error"}>
        {grade.passed ? "Зачтено" : "Пока не зачтено"} · {grade.score} из 100
      </p>
      {sections.map(([title, items]) => items.length > 0 && (
        <div key={title}>
          <h3>{title}</h3>
          <ul>{items.map((item, i) => <li key={i}>{item}</li>)}</ul>
        </div>
      ))}
    </div>
  )
}
