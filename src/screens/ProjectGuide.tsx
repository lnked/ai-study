import { useEffect, useRef, useState } from "react"
import { ArrowLeft, ArrowRight, ChevronDown, Copy, Search, X } from "lucide-react"
import chapters from "../../content/guide.json"

type Question = { q: string; a: string; prompt: string; check: string; code?: string }
type Chapter = { id: string; title: string; intro: string; items: Question[] }
const guide: Chapter[] = chapters
const link = (chapter: Chapter) => "#/project/" + chapter.id
const normalize = (text: string) => text.toLowerCase().replaceAll("ё", "е").replace(/\s+/g, " ").trim()

export function searchGuide(query: string, source: Chapter[] = guide) {
  const terms =
    normalize(query)
      .match(/"[^"]+"|«[^»]+»|\S+/g)
      ?.map((term) => term.replace(/["«»]/g, "")) ?? []
  return source
    .map((chapter) => ({
      ...chapter,
      items: chapter.items.filter((item) => {
        const full = normalize(
          [chapter.title, chapter.intro, item.q, item.a, item.prompt, item.check, item.code].join(" "),
        )
        return terms.every((term) => full.includes(term))
      }),
    }))
    .filter((chapter) => chapter.items.length)
}

function Answer({ item, open, copy }: { item: Question; open: boolean; copy: (text: string) => void }) {
  return (
    <details data-testid="guide-question" open={open}>
      <summary>
        {item.q}
        <ChevronDown aria-hidden="true" />
      </summary>
      <p>{item.a}</p>
      {item.code && (
        <pre>
          <code>{item.code}</code>
        </pre>
      )}
      <div className="guide-prompt">
        <strong>Промпт для ИИ</strong>
        <button
          type="button"
          className="guide-copy"
          data-testid="guide-copy"
          aria-label="Копировать промпт"
          title="Копировать промпт"
          onClick={() => copy(item.prompt)}
        >
          <Copy aria-hidden="true" />
        </button>
        <p>{item.prompt}</p>
      </div>
      <p className="guide-check">
        <strong>Как проверить</strong> {item.check}
      </p>
    </details>
  )
}

export function ProjectGuide({ route }: { route: string }) {
  const [query, setQuery] = useState("")
  const [notice, setNotice] = useState<{ text: string; duration: number } | null>(null)
  useEffect(() => {
    if (!notice) return
    const timeout = window.setTimeout(() => setNotice(null), notice.duration)
    return () => window.clearTimeout(timeout)
  }, [notice])

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setNotice({ text: "Промпт скопирован", duration: 2000 })
    } catch {
      setNotice({
        text: "Скопировать не удалось. Выделите текст промпта и скопируйте его вручную.",
        duration: 6000,
      })
    }
  }

  const input = useRef<HTMLInputElement>(null)
  const index = route === "#/project" ? 0 : guide.findIndex((chapter) => link(chapter) === route)
  const selected = guide[index]
  if (!selected)
    return (
      <section>
        <h1>Глава не найдена</h1>
        <a className="button" href="#/project">
          <ArrowLeft /> К справочнику
        </a>
      </section>
    )
  const searching = Boolean(query.trim())
  const visible = searching ? searchGuide(query) : [selected]
  const total = visible.reduce((n, chapter) => n + chapter.items.length, 0)
  return (
    <section className="guide">
      <div className="eyebrow">Справочник</div>
      <h1>Большой проект</h1>
      <p>
        В интернет-магазине «Сосна» хотят сделать доставку бесплатной для заказов от 2 000 ₽. Разберём, как
        найти нужный код, поставить задачу ИИ и проверить результат.
      </p>
      <div className="guide-search" role="search">
        <Search aria-hidden="true" />
        <input
          type="search"
          data-testid="guide-search"
          ref={input}
          aria-label="Поиск по справочнику"
          placeholder="Поиск по всем главам"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {query && (
          <button
            data-testid="guide-clear"
            className="light"
            onClick={() => {
              setQuery("")
              input.current?.focus()
            }}
          >
            <X aria-hidden="true" />
            Сбросить
          </button>
        )}
      </div>
      <div role="status" className="guide-copy-notice">{notice?.text}</div>
      <div className="guide-grid">
        <aside className="guide-toc" aria-label="Оглавление" data-testid="guide-toc">
          <strong>Оглавление</strong>
          {guide.map((chapter, i) => (
            <a
              key={chapter.id}
              href={link(chapter)}
              aria-current={!searching && chapter === selected ? "page" : undefined}
              onClick={() => setQuery("")}
            >
              <span>{i + 1}</span>
              {chapter.title}
            </a>
          ))}
        </aside>
        <select
          data-testid="guide-select"
          aria-label="Перейти к главе"
          value={searching ? "" : link(selected)}
          onChange={(event) => {
            setQuery("")
            location.hash = event.target.value
          }}
        >
          <option disabled value="">
            Перейти к главе
          </option>
          {guide.map((chapter, i) => (
            <option key={chapter.id} value={link(chapter)}>
              {i + 1}. {chapter.title}
            </option>
          ))}
        </select>
        <div className="guide-results">
          <div role="status" data-testid="guide-count">
            {searching && "Найдено вопросов — " + total}
          </div>
          {!total && <p>Попробуйте другое слово или более короткую фразу.</p>}
          {visible.map((chapter, i) => (
            <article key={chapter.id} className="panel">
              <span className="badge">
                Глава {guide.findIndex((c) => c.id === chapter.id) + 1} из {guide.length}
              </span>
              <h2>
                {searching ? (
                  <a href={link(chapter)} onClick={() => setQuery("")}>
                    {chapter.title}
                  </a>
                ) : (
                  chapter.title
                )}
              </h2>
              <p>{chapter.intro}</p>
              {chapter.items.map((item, j) => (
                <Answer copy={copy} key={item.q} item={item} open={i === 0 && j === 0} />
              ))}
            </article>
          ))}
          {!searching && (
            <div className="guide-pager">
              {index > 0 && (
                <a className="button light" data-testid="guide-prev" href={link(guide[index - 1])}>
                  <ArrowLeft /> Назад
                </a>
              )}
              {index + 1 < guide.length && (
                <a className="button" data-testid="guide-next" href={link(guide[index + 1])}>
                  Дальше <ArrowRight />
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
