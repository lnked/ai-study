import { StudyLinks } from "./Start"
import { onlineGrading } from "../learning/grade"
import { CourseArt } from "./CourseArt"
import { ArrowRight, Check, ChevronDown, Trash2 } from "lucide-react"
import type { Course } from "../../scripts/schema"
import type { Overview } from "../learning/rules"
import chapters from "../../content/guide.json"

export const names = { choice: "Разбор", rewrite: "Правка запроса", independent: "Самостоятельная работа" }
export type Row = Overview["rows"][number]

function Counter({ info }: { info: Overview }) {
  return (
    <div className="counter">
      <span data-testid="count">
        {info.count} из {info.rows.length}
      </span>
      <progress aria-label="Пройдено уроков" max={info.rows.length} value={info.count} />
    </div>
  )
}

export function Dashboard({ course, info }: { course: Course; info: Overview }) {
  const { suggested, current, resume, count, rows } = info
  const selectedModule = suggested?.lesson.moduleId ?? rows[0].lesson.moduleId
  const taskCount = rows.reduce((sum, row) => sum + row.tasks.length, 0)
  return (
    <div className="home">
      <section className="intro">
        <div>
          <p className="course-name">Курс для начинающих · {rows.length} уроков · {taskCount} заданий</p>
          <h1>Как сделать свой первый сайт с ИИ</h1>
          <p className="course-purpose">
            Соберём сайт веломастерской. Вы научитесь ставить задачи ИИ, проверять код в браузере и исправлять ошибки.
          </p>
          <div className="actions">
            <a data-testid="start" className="button" href={resume}>
              {!suggested ? "Мой прогресс" : current || count ? "Продолжить урок " + suggested.number : "Начать первый урок"}
              <ArrowRight />
            </a>
            <span>{!suggested ? "Курс пройден" : current || count ? suggested.lesson.title : "Без регистрации"}</span>
          </div>
        </div>
        <CourseArt />
      </section>
      <section className="map">
        <div className="feature">
          <h2>Карта курса</h2>
          <p>Пройдено уроков</p>
          <Counter info={info} />
          <a href="#/progress">Мой прогресс <ArrowRight /></a>
        </div>
        <div className="modules">
          {course.modules.map((module) => {
            const group = rows.filter((row) => row.lesson.moduleId === module.id)
            return (
              group.length > 0 && (
                <details data-module={module.id} key={module.id} open={module.id === selectedModule}>
                  <summary>
                    {module.title}
                    <ChevronDown />
                  </summary>
                  <div className="module-body">
                    {group.map((row) => (
                      <a
                        key={row.href}
                        href={row.href}
                        className={"lesson-link " + (suggested === row ? "selected" : "")}
                      >
                        <span className="bubble">{row.done ? <Check /> : row.number}</span>
                        <strong>{row.lesson.title}</strong>
                        <small>{row.done ? "Пройдено" : row.total + " / " + row.tasks.length}</small>
                        <ArrowRight />
                      </a>
                    ))}
                  </div>
                </details>
              )
            )
          })}
        </div>
      </section>
      <section className="resources">
        <h2>Материалы и практика</h2>
        <StudyLinks />
        <div className="modules">
          <a className="tool-map" href="#/tools">Практикум <ArrowRight /></a>
          <a className="tool-map" data-testid="toolkit-map" href="#/toolkit">
            Инструментарий <ArrowRight />
          </a>
          <a className="tool-map" href="./ai-design.html" data-testid="design-map">
            Дизайн с ИИ <ArrowRight />
          </a>
          <a className="tool-map" href="./free-ai.html" data-testid="free-map">
            Лайфхаки <small>ИИ бесплатно</small> <ArrowRight />
          </a>
          <details data-testid="project-map">
            <summary>
              Большой проект
              <small>{chapters.length} глав</small>
              <ChevronDown />
            </summary>
            <div className="module-body">
              {chapters.map((chapter, index) => (
                <a key={chapter.id} className="lesson-link" href={"#/project/" + chapter.id}>
                  <span className="bubble">{index + 1}</span>
                  <strong>{chapter.title}</strong>
                  <ArrowRight />
                </a>
              ))}
            </div>
          </details>
        </div>
      </section>
      {location.protocol !== "file:" && (
        <section className="course-guides">
          <h2>Пошаговые инструкции</h2>
          <a href="./site-with-ai.html">Как сделать сайт с ИИ</a>
          <a href="./code-with-ai.html">Как писать код с ИИ</a>
          <a href="./ai-prompts.html">Как составить промпт для ИИ</a>
        </section>
      )}
    </div>
  )
}

export function TaskLinks({ row }: { row: Row }) {
  return (
    <div className="module-body">
      {row.tasks.map(({ href, task, passed }, i) => (
        <a className="lesson-link" key={href} href={href}>
          <span className="bubble">{i + 1}</span>
          <strong>{names[task.kind]}</strong>
          {passed && <small>Готово</small>}
          <ArrowRight />
        </a>
      ))}
    </div>
  )
}

export function Progress({ info, reset }: { info: Overview; reset: () => void }) {
  return (
    <section className="column">
      <h1>Мой прогресс</h1>
      <div className="panel">
        <div className="map-head">
          <h2>Пройдено уроков</h2>
          <Counter info={info} />
        </div>
        {info.rows.map((row) => (
          <details data-module={row.lesson.moduleId} key={row.href} open={info.suggested === row}>
            <summary>
              {row.number}. {row.lesson.title}
              <small>{row.done ? "Пройдено" : row.total + " / " + row.tasks.length}</small>
              <ChevronDown />
            </summary>
            <TaskLinks row={row} />
          </details>
        ))}
      </div>
      <p>
        Черновики и прогресс сохраняются в этом браузере. При очистке данных они могут исчезнуть.
        {onlineGrading() && " По кнопке проверки письменный ответ передаётся ИИ через Groq."}
      </p>
      <button className="light" data-testid="reset" onClick={reset}>
        <Trash2 /> Сбросить прогресс
      </button>
    </section>
  )
}
