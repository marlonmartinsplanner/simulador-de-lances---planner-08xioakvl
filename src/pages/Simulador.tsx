import { useEffect, useRef, useState } from 'react'
// O aplicativo original (fonte da verdade) é um HTML único e autocontido.
// Carregamos o arquivo INTEIRO (via import ?raw do Vite) dentro de um iframe
// mesmo domínio: localStorage, pdf.js por CDN, exportações e impressão
// funcionam exatamente como no original. As imagens institucionais
// (banner e logo) enviadas pelo usuário entram por cima dos base64 embutidos.
import htmlBruto from '@/assets/simulador-lances-planner-v3-9c8dd.html?raw'
import bannerPlanner from '@/assets/fundodiagramadaplanner-9461b.png'
import logoPlanner from '@/assets/construtora-planner-engenharia-2c11f.png'

export default function SimuladorPage() {
  const frame = useRef<HTMLIFrameElement>(null)
  const [pronto, setPronto] = useState(false)

  useEffect(() => {
    const doc = frame.current?.contentDocument
    if (!doc || pronto) return
    // Substitui as imagens institucionais embutidas (base64) pelas anexadas:
    // --bg é a variável usada pelo banner do cabeçalho; .brand é o logo.
    const substituido = htmlBruto
      .replace(
        /:root\{--bg:url\("data:image\/webp;base64,[^"]+"\)/,
        `:root{--bg:url("${bannerPlanner}")`,
      )
      .replace(
        /(<img class="brand"[^>]*src=")data:image\/webp;base64,[^"]*(")/,
        `$1${logoPlanner}$2`,
      )
    doc.open()
    doc.write(substituido)
    doc.close()
    setPronto(true)
  }, [pronto])

  return (
    <iframe
      ref={frame}
      title="Simulador de Lances — Construtora Planner Engenharia"
      className="fixed inset-0 h-full w-full border-0"
      style={{ height: '100dvh' }}
    />
  )
}
