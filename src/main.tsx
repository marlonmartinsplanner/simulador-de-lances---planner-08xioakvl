/* Main entry point for the application - renders the root React component */
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './main.css'

function mostrarErro(msg: string, detalhe?: string) {
  const root = document.getElementById('root')
  if (!root) return
  root.innerHTML = `
    <div style="font-family:system-ui,sans-serif;padding:24px;max-width:760px;margin:0 auto">
      <h1 style="color:#a80018;font-size:18px;margin:0 0 8px">Falha ao carregar o aplicativo</h1>
      <p style="font-size:13px;color:#334">${msg}</p>
      <pre style="font-size:11px;background:#f6f8fb;border:1px solid #d5dbe7;border-radius:8px;padding:12px;overflow:auto;white-space:pre-wrap">${(detalhe || '').replace(/</g, '&lt;')}</pre>
    </div>`
}

window.addEventListener('error', (e) =>
  mostrarErro('Erro de execução', String(e.message) + '\n' + (e.error?.stack ?? '')),
)
window.addEventListener('unhandledrejection', (e) =>
  mostrarErro('Promessa rejeitada', String((e as any).reason?.stack ?? (e as any).reason)),
)

try {
  // @skip-protected: Do not remove. Required for React rendering.
  createRoot(document.getElementById('root')!).render(<App />)
} catch (e: any) {
  mostrarErro('Exceção na montagem do React', String(e?.stack ?? e))
}
