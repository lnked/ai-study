import { useEffect, useRef, useState } from "react"
import { ArrowLeft, ChevronDown } from "lucide-react"
import { ask, CoachError, criteria, mentorRequest, modes, tasks, total, trainingRequest,
  type Review, type Topic } from "../learning/coach"
import { maxAnswerLength, onlineGrading } from "../learning/grade"
import "../coach.css"

function useCoach() {
  const active = useRef<AbortController | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  useEffect(() => () => active.current?.abort(), [])
  async function send(request: Parameters<typeof ask>[0], receive: (result: Review) => void) {
    if (active.current) return
    const controller = active.current = new AbortController()
    setPending(true)
    setError("")
    try {
      const result = await ask(request, controller.signal)
      if (!controller.signal.aborted) receive(result)
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof CoachError ? e.message :
        "Не удалось получить ответ ИИ. Попробуйте позже или проверьте себя самостоятельно.")
    } finally {
      active.current = null
      setPending(false)
    }
  }
  return { send, pending, clearError: () => setError(""), status: <div role="status">
    {pending && <p>ИИ готовит ответ…</p>}
    {error && <p className="error">{error}</p>}
  </div> }
}

function Draft({ value, onChange, pending }: { value: string; onChange: (s: string) => void; pending: boolean }) {
  return <label className="coach-draft">Ваш промпт
    <textarea rows={5} value={value} disabled={pending} maxLength={maxAnswerLength}
      placeholder="Опишите, что нужно сделать, для кого и в каком виде нужен ответ."
      onChange={(event) => onChange(event.target.value)} />
  </label>
}

function Checklist() {
  return <details className="coach-check">
    <summary>Проверить себя самостоятельно <ChevronDown /></summary>
    {criteria.map((item) => <label key={item.label}><input type="checkbox" />
      <span><strong>{item.label} · {item.max}</strong> {item.check}</span>
    </label>)}
  </details>
}

export function Coach(topic: Topic) {
  return <Mentor key={topic.lessonId + "/" + topic.step} {...topic} />
}

function Mentor(topic: Topic) {
  const [mode, setMode] = useState<keyof typeof modes>("simple")
  const [draft, setDraft] = useState("")
  const [reply, setReply] = useState("")
  const { send, pending, clearError, status } = useCoach()
  const review = mode === "review"
  return <details className="coach">
    <summary>ИИ-наставник · шаг {topic.step + 1} <ChevronDown /></summary>
    {onlineGrading() ? <>
      <div className="coach-options">
        {(Object.keys(modes) as (keyof typeof modes)[]).map((key) =>
          <button key={key} className="light" disabled={pending} aria-pressed={mode === key}
            onClick={() => { setMode(key); setReply(""); clearError() }}>{modes[key]}</button>)}
      </div>
      {review && <Draft pending={pending} value={draft} onChange={(text) => { setDraft(text); setReply(""); clearError() }} />}
      <p className="coach-note">По кнопке ниже Groq получит тему и цель урока, текущий шаг и выбранную просьбу
        {review && " вместе с вашим промптом"}. Используйте вымышленные данные. ИИ может ошибаться.</p>
      <button disabled={pending || (review && !draft.trim())} onClick={() => {
        setReply("")
        void send(mentorRequest(topic, mode, draft), (result) => setReply(result.reply))
      }}>Спросить наставника</button>
      {status}
      <div aria-live="polite">{reply && <p className="coach-reply">{reply}</p>}</div>
    </> : <p>В офлайн-копии наставник недоступен. Попробуйте пересказать шаг своими словами.</p>}
    <Checklist />
  </details>
}

export function Trainer() {
  const [task, setTask] = useState(0)
  return <section className="column">
    <a className="back" href="#/"><ArrowLeft /> Карта курса</a>
    <div className="eyebrow">Практика без зачёта</div>
    <h1>Тренажёр промптов</h1>
    <p>Выберите задачу и напишите просьбу для ИИ. После разбора исправьте текст и сравните баллы.
      При смене задачи или уходе со страницы попытки сбросятся.</p>
    <div className="coach-options">
      {tasks.map(({ title }, i) => <button key={title} className="light" aria-pressed={i === task}
        onClick={() => setTask(i)}>{title}</button>)}
    </div>
    <PracticePrompt key={task} task={task} />
  </section>
}

type Attempt = Review & { draft: string }
function PracticePrompt({ task }: { task: number }) {
  const [draft, setDraft] = useState("")
  const [attempts, setAttempts] = useState<Attempt[]>([])
  const [current, previous] = attempts
  const { send, pending, clearError, status } = useCoach()
  return <div className="panel workbook coach-training">
    <h2>{tasks[task].title}</h2>
    <p>{tasks[task].brief}</p>
    <Draft pending={pending} value={draft} onChange={(text) => { setDraft(text); clearError() }} />
    <Checklist />
    {onlineGrading() ? <>
      <p className="coach-note">Для разбора Groq получит задание, критерии и ваш промпт.
        Не вводите пароли и личные данные. Оценка ИИ приблизительна.</p>
      <button disabled={pending || !draft.trim() || current?.draft.trim() === draft.trim()}
        onClick={() => void send(trainingRequest(task, draft), (review) =>
          setAttempts([{ ...review, draft }, ...attempts.slice(0, 1)]))}>
        {current ? "Проверить новую версию" : "Проверить промпт"}
      </button>
      {status}
    </> : <p>В офлайн-копии доступна самопроверка по шести критериям без оценки ИИ.</p>}
    <div aria-live="polite">
      {current && <section className="coach-result">
        <h2>{current.draft === draft ? "Оценка ИИ" : "Последняя проверка"} · {total(current.points)} из 100</h2>
        {previous && <p>В прошлый раз было {total(previous.points)} из 100.</p>}
        {criteria.map(({ label, max }, i) => <div key={label} className="coach-score">
          <span>{label}</span>
          <progress aria-label={label} value={current.points[i]} max={max} />
          <strong>{previous && <span>{previous.points[i]} → </span>}{current.points[i]} / {max}</strong>
        </div>)}
        <p className="coach-reply">{current.reply}</p>
        <details><summary>Проверенные промпты <ChevronDown /></summary>
          {attempts.map((attempt, i) => <p key={i}><strong>{i ? "Предыдущий" : "Последний"}</strong> · {attempt.draft}</p>)}
        </details>
      </section>}
    </div>
  </div>
}
