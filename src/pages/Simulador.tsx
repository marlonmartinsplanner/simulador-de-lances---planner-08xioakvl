import { useEffect, useRef } from 'react'
// O aplicativo original (fonte da verdade) é um HTML único e autocontido.
// Carregamos o arquivo INTEIRO (via import ?raw do Vite) dentro de um iframe
// mesmo domínio: localStorage, pdf.js por CDN, exportações e impressão
// funcionam exatamente como no original. As imagens institucionais
// (banner e logo) enviadas pelo usuário entram por cima dos base64 embutidos.
import pb from '@/lib/pocketbase/client'
import htmlBruto from '@/assets/simulador-lances-planner-792d1.html?raw'
import bannerPlanner from '@/assets/fundodiagramadaplanner-9461b.png'
import logoPlanner from '@/assets/construtora-planner-engenharia-2c11f.png'
import type { UsuarioPlanner } from '@/pages/TelaLogin'

export default function SimuladorPage({
  usuario,
  onSair,
}: {
  usuario: UsuarioPlanner
  onSair: () => void
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  // Guarda de carregamento único: o HTML é escrito no iframe UMA vez
  // (useRef em vez de estado — estado aqui causava repetição infinita).
  const carregou = useRef(false)

  useEffect(() => {
    if (carregou.current) return
    const doc = frame.current?.contentDocument
    if (!doc) return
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
    carregou.current = true
    doc.open()
    doc.write(substituido)
    doc.close()
    enviarUsuario()
  }, [])

  // Identidade do usuário logado para o simulador (aba Auditoria: campo "Quem").
  // Vai por postMessage quando o iframe termina de carregar e sempre que o
  // usuário logado muda (ex.: troca de conta).
  function enviarUsuario() {
    if (!carregou.current || !frame.current?.contentWindow) return
    const payload = {
      tipo: 'planner.usuario',
      nome: usuario.nome,
      email: usuario.email,
      token: pb.authStore.token,
      apiUrl: import.meta.env.VITE_POCKETBASE_URL || pb.baseUrl,
    }
    frame.current.contentWindow.postMessage(payload, window.location.origin)
  }

  useEffect(() => {
    enviarUsuario()
  }, [usuario])

  // O iframe responde: pede a identidade (planner.pedidoUsuario) quando perde
  // o postMessage original, e pede recarga (planner.pedidoRecarga) depois de
  // abrir uma licitação da nuvem — regravamos o HTML para o load() reler o
  // localStorage atualizado. O carregou.current volta a false só nesse pedido.
  useEffect(() => {
    function onMsg(ev: MessageEvent) {
      if (ev.origin !== window.location.origin) return
      const d = ev.data as { tipo?: string } | null
      if (!d || typeof d.tipo !== 'string') return
      if (d.tipo === 'planner.pedidoUsuario') {
        enviarUsuario()
      } else if (d.tipo === 'planner.pedidoRecarga') {
        carregou.current = false
        const doc = frame.current?.contentDocument
        if (!doc) return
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
        enviarUsuario()
      }
    }
    window.addEventListener('message', onMsg)
    return () => window.removeEventListener('message', onMsg)
  }, [usuario])

  return (
    <div className="fixed inset-0 flex flex-col" style={{ height: '100dvh' }}>
      <div className="flex items-center justify-end gap-3 border-b border-[#d3dfeb] bg-white px-4 py-2">
        <span className="text-[12px] text-[#4a6179]">
          {usuario.nome} <span className="text-[#8ba0b5]">·</span> {usuario.email}
        </span>
        <button
          type="button"
          onClick={onSair}
          className="rounded-md border border-[#c6d5e4] px-3 py-1.5 text-[12px] font-bold text-[#0d3563] transition-colors hover:bg-[#eef2f8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1860a8]"
        >
          Sair
        </button>
      </div>
      <iframe
        ref={frame}
        title="Simulador de Lances — Construtora Planner Engenharia"
        className="w-full flex-1 border-0"
      />
    </div>
  )
}
