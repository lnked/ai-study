export type Grade = {
  score: number
  passed: boolean
  strengths: string[]
  errors: string[]
  hints: string[]
}

export const maxAnswerLength = 3000
export const onlineGrading = () => ["http:", "https:"].includes(globalThis.location?.protocol)

function feedback(value: unknown): value is string[] {
  return Array.isArray(value) && value.length <= 5 &&
    value.every((item) => typeof item === "string" && item.trim() && [...item].length <= 400)
}

export function isGrade(value: unknown): value is Grade {
  if (!value || typeof value !== "object" || Object.keys(value).length !== 5) return false
  const { score, passed, strengths, errors, hints } = value as Partial<Grade>
  if (typeof score !== "number" || !Number.isInteger(score) || score < 0 || score > 100) return false
  if (!feedback(strengths) || !feedback(errors) || !feedback(hints)) return false
  if (passed !== (score >= 80)) return false
  return passed ? errors.length === 0 && strengths.length > 0 : errors.length > 0 && hints.length > 0
}

export async function requestGrade(
  taskId: string, alternative: boolean, answer: string, version: string, signal: AbortSignal,
) {
  const response = await fetch("/api/grade", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ taskId, alternative, answer, version }),
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]),
  })
  const data: unknown = await response.json()
  if (response.status === 200 && isGrade(data)) return data
  if (!response.ok && data && typeof data === "object" && "error" in data &&
      typeof data.error === "string" && data.error.trim()) return data.error
  throw Error("Invalid grade response")
}
