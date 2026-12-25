import { useEffect, useState } from "react"
import { createRoot } from "react-dom/client"
import { Header } from "./Header"
import { ArrowLeft, CircleAlert } from "lucide-react"
import raw from "../content/course.json"
import type { Course } from "../scripts/schema"
import { overview, type Attempt } from "./learning/rules"
import { createStore } from "./storage/store"
import { Dashboard, Progress } from "./screens/Dashboard"
import { Reader, Practice } from "./screens/Reader"
import { Toolkit } from "./screens/Toolkit"
import { ProjectGuide } from "./screens/ProjectGuide"
import { Start } from "./screens/Start"
import { Trainer } from "./screens/Coach"
import { Exercise } from "./screens/Exercise"
import "@fontsource-variable/inter"
import "./style.css"
import "./guide.css"

const course = raw as Course
const store = createStore(course.lessons)

function App() {
  const [route, navigate] = useState(location.hash || "#/")
  const [attempts, setAttempts] = useState(store.attempts)
  const [last, setLast] = useState(store.last)
  const [warning, warn] = useState(store.warning)
  const info = overview(course.lessons, attempts, last)
  const row = info.rows.find((r) => r.href === route || r.tasks.some((t) => t.href === route))
  const project = route === "#/project" || route.startsWith("#/project/")
  const toolkit = route === "#/toolkit" || route.startsWith("#/toolkit/")
  const active = row ? "#/" : project ? "#/project" : toolkit ? "#/toolkit" : route
  const task = row?.tasks.find((t) => t.href === route)?.task

  useEffect(() => {
    function follow() {
      navigate(location.hash || "#/")
    }
    window.addEventListener("hashchange", follow)
    return () => window.removeEventListener("hashchange", follow)
  }, [])
  const valid = !!row
  useEffect(() => {
    document.querySelector("main")?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
    if (valid) {
      setLast(route)
      store.save("last", route)
      warn(store.warning)
    }
  }, [route, valid])

  function update(slot: string, value: Attempt) {
    setAttempts({ ...attempts, [slot]: value })
    store.save(slot, value)
    warn(store.warning)
  }
  function reset() {
    if (!window.confirm("Удалить ответы, черновики и весь прогресс этого курса в браузере?")) return
    store.clear()
    setAttempts({})
    setLast("")
    warn(store.warning)
  }

  return (
    <>
      <Header key={"header:" + route} active={active} />
      {warning && (
        <aside className="warning" role="alert" data-testid="warning">
          <CircleAlert />
          {warning}
        </aside>
      )}
      <main key={route} tabIndex={-1} data-module={row?.lesson.moduleId}>
        {route === "#/" ? (
          <Dashboard info={info} course={course} />
        ) : route === "#/trainer" ? (
          <Trainer />
        ) : /^#\/(start(\/[a-z]+)?|glossary|library|projects)$/.test(route) ? (
          <Start route={route} />
        ) : route === "#/progress" ? (
          <Progress info={info} reset={reset} />
        ) : route === "#/tools" ? (
          <Practice course={course} />
        ) : toolkit ? (
          <Toolkit route={route} />
        ) : project ? (
          <ProjectGuide route={route} />
        ) : row && task ? (
          <Exercise
            course={course}
            row={row}
            task={task}
            attempts={attempts}
            update={update}
            next={info.next}
          />
        ) : row ? (
          <Reader course={course} row={row} />
        ) : (
          <section>
            <h1>Страница не найдена</h1>
            <a href="#/" className="button">
              <ArrowLeft /> Вернуться на карту
            </a>
          </section>
        )}
      </main>
    </>
  )
}
createRoot(document.getElementById("root")!).render(<App />)
