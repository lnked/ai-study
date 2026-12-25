import { readFileSync } from "node:fs"
import { validate } from "./schema"

try {
  const raw = readFileSync("content/course.json", "utf-8")
  const { lessons } = validate(JSON.parse(raw), process.argv.includes("--pilot"))
  console.log("Уроков —", lessons.length, "заданий —", lessons.flatMap((l) => l.tasks).length)
} catch (error) {
  console.error("content/course.json", error instanceof Error ? error.message : error)
  process.exitCode = 1
}
