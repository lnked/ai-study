import { useState } from "react"
import { Asterisk, Menu, X } from "lucide-react"

const links = [
  ["#/", "Карта курса"],
  ["#/progress", "Мой прогресс"],
  ["#/tools", "Практикум"],
  ["#/toolkit", "Инструментарий"],
  ["./ai-design.html", "Дизайн с ИИ"],
  ["./free-ai.html", "Лайфхаки"],
  ["#/project", "Большой проект"],
]

export function Header({ active, fromArticle = false }: { active: string; fromArticle?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <header
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          setOpen(false)
          event.currentTarget.querySelector("button")?.focus()
        }
      }}
    >
      <div className="bar">
        <a className="logo" href={fromArticle ? "./" : "#/"} aria-label="На карту курса" onClick={() => setOpen(false)}>
          <Asterisk strokeWidth={4} /> Study Int
        </a>
        <button
          className="menu-toggle"
          aria-label={open ? "Закрыть меню" : "Открыть меню"}
          aria-expanded={open}
          aria-controls="course-nav"
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
        <nav id="course-nav" data-open={open} aria-label="Курс">
          {links.map(([href, label]) => (
            <a
              key={href}
              href={fromArticle && href.startsWith("#") ? "./" + href : href}
              aria-current={active === href ? "page" : undefined}
              onClick={() => setOpen(false)}
            >
              {label}
            </a>
          ))}
        </nav>
      </div>
    </header>
  )
}
