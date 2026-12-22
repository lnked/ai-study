import { useState } from "react"
import { CircleCheck, CircleHelp, PanelsTopLeft, Smartphone } from "lucide-react"
import type { Lesson } from "../../scripts/schema"

const products = [
  { id: "site", label: "Сайт", Icon: PanelsTopLeft },
  { id: "app", label: "Приложение", Icon: Smartphone },
]

export function PromptComparison({ lesson }: { lesson: Lesson }) {
  const [index, select] = useState(0)
  const sample = lesson.comparisons?.[index]
  if (!sample) return null
  return (
    <section className="panel comparison" aria-labelledby="compare-title">
      <div className="comparison-head">
        <h2 id="compare-title">Сравните промпты</h2>
        <div role="group" aria-label="Тип проекта">
          {products.map(({ id, label, Icon }, i) => (
            <button
              key={id}
              className="light"
              data-testid={"compare-" + id}
              aria-pressed={i === index}
              onClick={() => select(i)}
            >
              <Icon aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
      </div>
      <div className="comparison-pair" aria-live="polite" aria-atomic="true">
        <div>
          <h3>
            <CircleHelp aria-hidden="true" /> Слабый промпт
          </h3>
          <p>{sample.weak}</p>
          <dl>
            <dt>Что неясно</dt>
            <dd>{sample.gap}</dd>
            <dt>Что может сделать ИИ</dt>
            <dd>{sample.risk}</dd>
          </dl>
        </div>
        <div>
          <h3>
            <CircleCheck aria-hidden="true" /> Улучшенный промпт
          </h3>
          <p>{sample.strong}</p>
          <dl>
            <dt>Что добавить</dt>
            <dd>{sample.add}</dd>
            <dt>Почему так лучше</dt>
            <dd>{sample.why}</dd>
          </dl>
        </div>
      </div>
    </section>
  )
}
