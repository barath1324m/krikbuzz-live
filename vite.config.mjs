export default {
  define: process.env.VERCEL ? {
    "import.meta.env.VITE_API_ORIGIN": JSON.stringify(process.env.VITE_API_ORIGIN || "https://krikbuzz-live-api-keby.onrender.com")
  } : {},
  server:{proxy:{'/api':'http://localhost:8181','/ws':{target:'ws://localhost:8181',ws:true}}}
}
