import { ArrowRight, Check, ChevronDown, Map as MapIcon, Trash2 } from "lucide-react"
import type { Course } from "../../scripts/schema"
import type { Overview } from "../learning/rules"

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
  const title = suggested?.lesson.title ?? "Все уроки пройдены"
  return (
    <div className="home">
      <section className="intro">
        <div className="eyebrow">
          Практический курс <i /> {rows.length} уроков
        </div>
        <h1>Мой первый сайт с ИИ</h1>
        <p>
          Научитесь ставить задачи ИИ, проверять результат и исправлять ошибки на примере сайта
          веломастерской.
        </p>
      </section>
      <aside className="spotlight">
        <img src={import.meta.env.BASE_URL + "hero.png"} alt="" />
        <div className="panel feature">
          <span className="badge">{suggested ? "Урок " + suggested.number : "Курс завершён"}</span>
          <h2>{title}</h2>
          {suggested && <p>{suggested.lesson.goal}</p>}
          <a data-testid="start" className="button" href={resume}>
            {!suggested ? "Мой прогресс" : current || count ? "Продолжить" : "Начать урок"} <ArrowRight />
          </a>
        </div>
      </aside>
      <section className="panel map">
        <div className="map-head">
          <span className="icon">
            <MapIcon />
          </span>
          <h2>Карта курса</h2>
          <Counter info={info} />
        </div>
        {course.modules.map((module) => {
          const group = rows.filter((row) => row.lesson.moduleId === module.id)
          return (
            group.length > 0 && (
              <details key={module.id} open={module.id === selectedModule}>
                <summary>
                  {module.title}
                  <ChevronDown />
                </summary>
                {group.map((row) => (
                  <a
                    key={row.href}
                    href={row.href}
                    className={"lesson-link " + (suggested === row ? "selected" : "")}
                  >
                    <span className="bubble">{row.done ? <Check /> : row.number}</span>
                    <strong>{row.lesson.title}</strong>
                    <small>{row.done ? "Пройдено" : row.total + " / 3"}</small>
                    <ArrowRight />
                  </a>
                ))}
              </details>
            )
          )
        })}
      </section>
    </div>
  )
}

export function TaskLinks({ row }: { row: Row }) {
  return (
    <div>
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
          <details key={row.href} open={info.suggested === row}>
            <summary>
              {row.number}. {row.lesson.title}
              <small>{row.done ? "Пройдено" : row.total + " / 3"}</small>
              <ChevronDown />
            </summary>
            <TaskLinks row={row} />
          </details>
        ))}
      </div>
      <p>Ответы и прогресс хранятся только в этом браузере. При очистке данных они могут исчезнуть.</p>
      <button className="light" data-testid="reset" onClick={reset}>
        <Trash2 /> Сбросить прогресс
      </button>
    </section>
  )
}
