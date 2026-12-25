export {}
const status = document.createElement("div")
status.setAttribute("role", "status")
document.querySelector(".tips")?.append(status)
let timer: number
for (const snippet of document.querySelectorAll<HTMLElement>(".tips blockquote, .tips pre")) {
  const wrapper = document.createElement("div")
  wrapper.className = "snippet"
  const button = document.createElement("button")
  button.type = "button"
  button.className = "light"
  button.title = snippet.matches("pre") ? "Скопировать команду" : "Скопировать промпт"
  button.setAttribute("aria-label", button.title)
  button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V4q0-2-2-2H4Q2 2 2 4v9q0 2 2 2h1"/></svg>'
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(snippet.textContent ?? "")
      status.textContent = "Скопировано"
    } catch {
      window.getSelection()?.selectAllChildren(snippet)
      status.textContent = "Скопируйте выделенный текст вручную"
    }
    window.clearTimeout(timer)
    timer = window.setTimeout(() => { status.textContent = "" }, 2800)
  })
  snippet.replaceWith(wrapper)
  wrapper.append(snippet, button)
}
