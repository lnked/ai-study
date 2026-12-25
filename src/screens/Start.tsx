import { Fragment, useState } from "react"
import { ArrowLeft, ArrowRight, Check, Copy } from "lucide-react"
import { chapters } from "../learning/path"
import { projects, prompts, terms } from "../learning/workshop"
import raw from "../../content/course.json"
import "./start.css"

const sections = [
  ["start", "С нуля"],
  ["trainer", "Тренажёр"],
  ["glossary", "Словарь"],
  ["library", "Библиотека промптов"],
  ["projects", "Учебные проекты"],
] as const

export function StudyLinks() {
  return (
    <div className="study-links">
      {sections.map(([id, name]) => (
        <a href={"#/" + id} key={id}>
          {name}
        </a>
      ))}
    </div>
  )
}

function CopyText({ text, code = false }: { text: string; code?: boolean }) {
  const [state, set] = useState("")
  return (
    <div className="study-sample">
      {code ? (
        <pre>
          <code>{text}</code>
        </pre>
      ) : (
        <p>{text}</p>
      )}
      <button
        className="light"
        title="Копировать"
        aria-label="Копировать"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text)
            set("Скопировано")
          } catch {
            set("Выделите текст и скопируйте вручную")
          }
        }}
      >
        {state === "Скопировано" ? <Check /> : <Copy />}
      </button>
      <span role="status">{state}</span>
    </div>
  )
}

function Booking() {
  const [step, go] = useState(0)
  const [busy, setBusy] = useState(false)
  const phases = ["Форма", "API", "Сервер", "База данных", "Экран"]
  const story = [
    "Посетитель выбрал субботу, 12:00. Пока запись существует только на экране.",
    "Браузер передаёт POST /bookings и выбранное время. Ответ ещё не пришёл.",
    "Сервер проверяет пользователя, формат времени и право записи.",
    busy ? "Место уже занято. База отклоняет повторную запись." : "База сохраняет заявку и выдаёт номер 17.",
    busy
      ? "409 · Время занято. Предложите другое время и сохраните заполненные поля."
      : "201 · Запись №17 создана. Покажите время и подтверждение.",
  ]
  return (
    <div className="panel workbook booking">
      <h2>Путь заявки через API</h2>
      <p>Учебная схема. Запросы остаются в браузере.</p>
      <label>
        <input
          type="checkbox"
          checked={busy}
          onChange={(e) => {
            setBusy(e.target.checked)
            go(0)
          }}
        />{" "}
        Время уже занято
      </label>
      <ol>
        {phases.map((label, i) => (
          <li key={label} aria-current={step === i ? "step" : undefined}>
            {label}
          </li>
        ))}
      </ol>
      <p key={step} role="status">
        {story[step]}
      </p>
      <button onClick={() => go((step + 1) % phases.length)}>
        {step === 4 ? "Сначала" : "Следующий шаг"} <ArrowRight />
      </button>
    </div>
  )
}

type Term = keyof typeof terms
const keys = Object.keys(terms) as Term[]
const words = new RegExp(
  "(?<![.\\p{L}\\p{N}])(" + keys.map((k) => k.replaceAll(".", "\\.")).join("|") + ")(?![\\p{L}\\p{N}])",
  "giu",
)
export function Explain({ text }: { text: string }) {
  const [active, toggle] = useState<number>()
  return (
    <>
      {text.split(words).map((piece, i) => {
        const term = i % 2 && keys.find((k) => k.toLowerCase() === piece.toLowerCase())
        return term ? (
          <Fragment key={i}>
            <button
              className="word"
              aria-expanded={active === i}
              onClick={() => toggle(active === i ? undefined : i)}
            >
              {piece}
            </button>
            {active === i && (
              <span className="definition">
                {" "}
                {terms[term]} <a href="#/glossary">Словарь ↗</a>{" "}
              </span>
            )}
          </Fragment>
        ) : (
          piece
        )
      })}
    </>
  )
}

function Chapter({ id }: { id: string }) {
  const i = chapters.findIndex((item) => item.id === id)
  const item = chapters[i]
  if (!item)
    return (
      <>
        <h1>С нуля до публикации</h1>
        <p>
          Если раньше не писали код, начните с первого файла. Для продолжения откройте нужную главу. Этот
          маршрут можно проходить без регистрации и без зачёта в основных уроках.
        </p>
        <div className="study-grid">
          {chapters.map((c) => (
            <a className="panel workbook" key={c.id} href={"#/start/" + c.id}>
              <h2>
                {c.title} <ArrowRight />
              </h2>
              <p>{c.goal}</p>
            </a>
          ))}
        </div>
        <a href="#/lesson/lesson-01" className="button">
          К основному курсу
        </a>
      </>
    )
  const next = chapters[i + 1]
  return (
    <>
      <a className="back" href="#/start">
        Все главы
      </a>
      <h1>{item.title}</h1>
      <p>{item.goal}</p>
      {item.parts.map((part, j) => (
        <Fragment key={part[0]}>
          <section className="study-part">
            <h2>{part[0]}</h2>
            <p>
              <Explain text={part[1]} />
            </p>
            {part.length === 3 && <CopyText code text={part[2]} />}
          </section>
          {item.id === "app" && j === 0 && <Booking />}
        </Fragment>
      ))}
      <details className="panel workbook">
        <summary>{item.question}</summary>
        <p>{item.answer}</p>
      </details>
      <a className="back" href={item.link[0]}>
        {item.link[1]} ↗
      </a>
      <div className="actions">
        {i > 0 && (
          <a className="button light" href={"#/start/" + chapters[i - 1].id}>
            Назад
          </a>
        )}
        <a className="button" href={next ? "#/start/" + next.id : "#/lesson/lesson-01"}>
          {next?.title ?? "Перейти к урокам"} <ArrowRight />
        </a>
      </div>
    </>
  )
}

function Catalog({ section }: { section: string }) {
  const [filter, set] = useState("")
  const [category, choose] = useState("")
  const dictionary = section === "glossary"
  const library = section === "library"
  const items = dictionary
    ? keys.map((k) => [k, "", "", terms[k], ""])
    : library
      ? [
          ...prompts,
          ...raw.lessons.flatMap((lesson) =>
            lesson.comparisons.map((sample, i) => [
              lesson.title,
              i ? "Приложение" : "Сайт",
              sample.strong,
              sample.why,
              "Слабая версия — «" + sample.weak + "». " + sample.gap,
            ]),
          ),
        ]
      : projects.map(([title, level, goal, prompt, steps, result]) => [
          title,
          level,
          prompt,
          goal + " " + steps,
          "Проверка. " + result,
        ])
  const visible = items.filter(
    (row) =>
      (!category || category === row[1]) && row.join(" ").toLowerCase().includes(filter.trim().toLowerCase()),
  )
  return (
    <>
      <h1>{sections.find(([slug]) => slug === section)?.[1]}</h1>
      <p>
        {dictionary
          ? "Нажмите на термин, чтобы увидеть объяснение."
          : library
            ? "Замените фрагменты в квадратных скобках своими данными. Примеряйте запрос к своему проекту и проверяйте ответ."
            : "Начните с маленькой версии в отдельной папке. Здесь задания для самостоятельной сборки. После каждого шага проверьте результат и сохраните рабочую копию."}
      </p>
      <div className="study-search">
        <input
          type="search"
          value={filter}
          onChange={(e) => set(e.target.value)}
          aria-label="Поиск"
          placeholder="Найти по слову"
        />
        {!dictionary && (
          <select aria-label="Категория" value={category} onChange={(e) => choose(e.target.value)}>
            <option value="">Все категории</option>
            {[...new Set(items.map((row) => row[1]))].map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        )}
      </div>
      <p role="status">
        Найдено — {visible.length} из {items.length}
      </p>
      {visible.map(([title, group, prompt, description, check]) => (
        <details className="study-entry" key={group + title}>
          <summary>
            {title} {group && <span>{group}</span>}
          </summary>
          <p>{description}</p>
          {prompt && <CopyText text={prompt} />} {check && <p>{check}</p>}
        </details>
      ))}
      {dictionary ? (
        <Booking />
      ) : (
        <a className="button" href="#/trainer">
          Открыть тренажёр
        </a>
      )}
    </>
  )
}

export function Start({ route }: { route: string }) {
  const [, section, id] = route.split("/")
  return (
    <div className="column study" data-chapter={id}>
      <a className="back" href="#/">
        <ArrowLeft />
        Карта курса
      </a>
      <StudyLinks />
      {section === "start" ? <Chapter id={id} /> : <Catalog section={section} />}
    </div>
  )
}
