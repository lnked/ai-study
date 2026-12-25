import { Explain, StudyLinks } from "./Start"
import { openingQuestion } from "./CourseArt"
import { onlineGrading } from "../learning/grade"
import { Coach } from "./Coach"
import { useState } from "react"
import { ArrowLeft, ArrowRight, ExternalLink, RotateCcw } from "lucide-react"
import type { Course } from "../../scripts/schema"
import { PromptComparison } from "./PromptComparison"
import { TaskLinks, type Row } from "./Dashboard"

const related: Record<string, [string, string]> = {
  "lesson-02": ["#/toolkit/harness", "Что может агент"],
  "lesson-05": ["#/toolkit", "Выбрать инструмент"],
  "lesson-10": ["#/toolkit/dialogue", "Продолжить диалог"],
  "lesson-15": ["#/toolkit/practice", "Проверить себя"],
}

export function Reader({ course, row }: { course: Course; row: Row }) {
  const [index, setIndex] = useState(0)
  const { lesson, tasks } = row
  const { steps } = lesson
  const resource = related[lesson.id]
  const step = steps[index]
  const opening = lesson.id === "lesson-01" && index === 0
  return (
    <section className="column reader">
      <a className="back" href="#/">
        <ArrowLeft /> Карта курса
      </a>
      <div className="eyebrow">Урок {row.number}</div>
      <h1>{lesson.title}</h1>
      {!opening && <p>{lesson.goal}</p>}
      <div className="panel workbook">
        <div aria-live="polite">
          <span className="badge">
            Шаг {index + 1} из {steps.length}
          </span>
          {/* Step text is part of the saved grading version. Keep the shorter introduction local. */}
          <h2>{opening ? openingQuestion : step.title}</h2>
          {opening ? (
            <>
              <p>Сколько стоит замена камеры? Успею ли я до закрытия? Выберите один вопрос.</p>
              <p>
                <Explain text="Мастер написал ИИ «Сделай сайт веломастерской». Как изменить этот промпт, чтобы на странице сразу был виден ответ на ваш вопрос?" />
              </p>
              {!onlineGrading() && <p className="notice">В офлайн-копии вы проверяете ответы сами по критериям задания.</p>}
            </>
          ) : (
            <p><Explain key={index} text={step.text} /></p>
          )}
        </div>
        <div className="actions">
          <button className="light" data-testid="step-reset" disabled={!index} onClick={() => setIndex(0)}>
            <RotateCcw /> Сначала
          </button>
          <button
            className="light"
            data-testid="step-back"
            disabled={!index}
            onClick={() => setIndex(index - 1)}
          >
            <ArrowLeft /> Назад
          </button>
          {index < steps.length - 1 ? (
            <button data-testid="step-next" onClick={() => setIndex(index + 1)}>
              Дальше <ArrowRight />
            </button>
          ) : (
            <a className="button" href={(tasks.find((t) => !t.passed) ?? tasks[0]).href}>
              К заданиям <ArrowRight />
            </a>
          )}
        </div>
      </div>
      <Coach lessonId={lesson.id} step={index} />
      <a className="back" href="#/glossary">Словарь терминов <ArrowRight /></a>
      {resource && (
        <a className="back" href={resource[0]}>
          Инструментарий · {resource[1]} <ArrowRight />
        </a>
      )}
      <PromptComparison lesson={lesson} />
      <h2>Практика</h2>
      <TaskLinks row={row} />
      {lesson.id === "lesson-06" && <Tools course={course} />}
    </section>
  )
}

function Tools({ course }: { course: Course }) {
  return (
    <>
      <h2>Варианты инструментов</h2>
      <a href="#/toolkit" className="tool-source">Инструментарий и сравнение способов работы <ArrowRight /></a>
      <p>Выберите один инструмент. Используйте то же задание и те же проверки для всех вариантов.</p>
      {course.tools.map((tool) => (
        <details key={tool.name}>
          <summary>
            {tool.name} <span>+</span>
          </summary>
          <p>{tool.access}</p>
          <ol>
            {tool.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
          <a className="back" href={tool.url} rel="noreferrer" target="_blank">
            Документация {tool.name}
            <ExternalLink />
          </a>
        </details>
      ))}
    </>
  )
}

export function Practice({ course }: { course: Course }) {
  const lesson = course.lessons.find((item) => item.id === "lesson-06")
  return (
    <section className="column">
      <div className="eyebrow">Практикум</div>
      <h1>Одна задача, разные инструменты</h1>
      <StudyLinks />
      {lesson && (
        <div className="panel workbook">
          <h2>{lesson.title}</h2>
          <p>{lesson.goal}</p>
          {lesson.steps.map((step) => (
            <p key={step.title}>
              <strong>{step.title}</strong> · {step.text}
            </p>
          ))}
          <a className="button" href="#/lesson/lesson-06">
            К уроку 6 <ArrowRight />
          </a>
        </div>
      )}
      <Tools course={course} />
    </section>
  )
}
