import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import { pages, seo } from "./scripts/seo.ts"

const proxy = { "^/api/grade$": "http://127.0.0.1:5194" }

export default defineConfig({
  base: "./",
  plugins: [react(), seo(process.env.SITE_URL)],
  build: { rolldownOptions: { input: pages } },
  server: { port: 5192, strictPort: true, proxy },
  preview: { port: 5192, strictPort: true, proxy },
})
