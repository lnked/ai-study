import { createRoot } from "react-dom/client"
import { Header } from "./Header"

const active = "./" + location.pathname.split("/").pop()
createRoot(document.getElementById("article-header")!).render(<Header active={active} fromArticle />)
