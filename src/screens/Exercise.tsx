import { useState } from "react"
import { ArrowLeft, ArrowRight, Columns2, Lightbulb } from "lucide-react"
import type { Course, Task } from "../../scripts/schema"
import { assess, change, type Action, type Attempt, type Attempts } from "../learning/rules"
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
  const { attempt, unchanged, slot, primary, stale, missing, alternative, assignment, passed } = assess(
    task,
    attempts,
  )
  const send = (action: Action) => update(slot, change(attempt, action))
  const comparison = row.lesson.id === "lesson-08" && task.kind === "rewrite"
  const sample = course.examples[attempt.sample]
  const free = task.kind !== "choice"
  const independent = task.kind === "independent"
  const feedback = passed
    ? free
      ? "Самопроверка пройдена"
      : "Верно!"
    : !free
      ? attempt.answer
        ? "Попробуйте ещё раз."
        : "Выберите ответ."
      : !attempt.answer.trim()
        ? "Напишите ответ."
        : unchanged
          ? "Измените исходный запрос перед проверкой."
          : "Проверьте ещё один пункт — " + missing[0]?.text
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
                  <button className="light" data-testid="solution" onClick={() => send({ type: "reveal" })}>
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
              Используйте учебные данные без личных данных и ключей. Ответ виден другим пользователям этого
              браузера.
            </p>
            <textarea
              id="answer"
              aria-describedby="privacy"
              data-testid="answer"
              rows={6}
              value={attempt.answer}
              spellCheck={false}
              placeholder="Напишите свой вариант…"
              onChange={(e) => send({ type: "answer", text: e.target.value })}
            />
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
          </>
        )}
        <div aria-live="polite">
          {attempt.checked && (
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
          <button data-testid="check" onClick={() => send({ type: "check" })}>
            Проверить
          </button>
        )}
      </div>
    </section>
  )
}
