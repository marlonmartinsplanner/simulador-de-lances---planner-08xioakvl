import pb from '@/lib/pocketbase/client'
import type { UsuarioPlanner } from '@/pages/TelaLogin'

/**
 * Ponte dos ANEXOS DA ATA (v0.0.111) — coleção `sim_ata_anexos`.
 *
 * O HTML do simulador pede por postMessage (planner.ata.*): listar, enviar
 * arquivos escolhidos no computador, baixar de volta e excluir. Aqui fica
 * toda a fala com o servidor, sempre com a sessão do usuário logado — as
 * regras da coleção (migration 1733000003) exigem auth + verified + não
 * bloqueado, sem filtro de dono, no mesmo padrão das outras coleções sim_*
 * (anexos são conteúdo da ata, compartilhados pela equipe). O PocketBase
 * grava o arquivo na API nativa de arquivos da coleção — nenhum hook novo.
 *
 * Confirmação honesta: "anexado" só volta depois do 200 real do servidor;
 * erro chega como planner.ata.anexo-erro com mensagem em português.
 */

const ID_VALIDO = /^[A-Za-z0-9_-]{1,80}$/
/** Mesmos limites do campo `arquivo` na migration (10 MB e tipos aceitos). */
const TAMANHO_MAX = 10 * 1024 * 1024
const TIPOS_ACEITOS = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
  'text/plain',
])
const EXTENSOES_ACEITAS = /\.(pdf|png|jpe?g|webp|docx|xlsx|csv|txt)$/i

type Dicionario = Record<string, unknown>

interface RegistroAnexo {
  id: string
  lic_id: string
  arquivo: string
  quem: string
  email: string
  anexado_em: string
  tamanho: number
}

/** Item pronto para o HTML renderizar (só texto, sem URL montada nele). */
interface AnexoLista {
  id: string
  nome: string
  tamanho: number
  quem: string
  email: string
  anexadoEm: string
}

function eDicionario(v: unknown): v is Dicionario {
  return typeof v === 'object' && v !== null
}

function texto(v: unknown, max: number): string {
  return typeof v === 'string' ? v.slice(0, max) : ''
}

/** Nome do arquivo higienizado para download (sem / \ : * ? " < > |). */
function nomeDownload(nome: string): string {
  return nome.replace(/[/\\:*?"<>|]/g, '_') || 'anexo'
}

function normalizarAnexo(r: RegistroAnexo): AnexoLista | null {
  if (!eDicionario(r)) return null
  const id = texto(r.id, 80)
  const arquivos = Array.isArray(r.arquivo) ? r.arquivo : [r.arquivo]
  const nome = texto(arquivos[0], 300)
  if (!ID_VALIDO.test(id) || !nome) return null
  return {
    id,
    nome,
    tamanho: typeof r.tamanho === 'number' && isFinite(r.tamanho) ? r.tamanho : 0,
    quem: texto(r.quem, 200),
    email: texto(r.email, 200),
    anexadoEm: texto(r.anexado_em, 40),
  }
}

/** URL nativa de arquivo do PocketBase, só para download pelo usuário. */
function urlArquivo(reg: RegistroAnexo): string {
  const arquivos = Array.isArray(reg.arquivo) ? reg.arquivo : [reg.arquivo]
  return pb.files.getURL(reg as unknown as Record<string, unknown>, texto(arquivos[0], 300))
}

function mensagemErro(e: unknown): string {
  const d = eDicionario(e) ? e : {}
  const resp = eDicionario(d.response) ? (d.response as Dicionario) : {}
  const bruta =
    (typeof resp.message === 'string' && resp.message) ||
    (typeof d.message === 'string' && d.message) ||
    ''
  if (/size|tamanho/i.test(bruta)) return 'Arquivo maior que o limite de 10 MB.'
  if (/mime|type|formato/i.test(bruta)) return 'Tipo de arquivo não aceito pela ata.'
  if (/verification required|Only superusers/i.test(bruta))
    return 'Sessão sem permissão para anexar (conta não confirmada?). Refaça o login.'
  if (bruta) return 'O servidor recusou o anexo: ' + bruta.slice(0, 160)
  return 'Falha de conexão. Verifique a rede e tente de novo.'
}

/**
 * Liga a ponte de anexos ao iframe. Devolve a função de limpeza.
 * `janela` devolve o contentWindow do iframe.
 */
export function iniciarAtaAnexos({
  usuario,
  janela,
}: {
  usuario: UsuarioPlanner
  janela: () => Window | null | undefined
}): () => void {
  let ativo = true
  const colec = () => pb.collection('sim_ata_anexos')

  function enviar(msg: Dicionario) {
    const w = janela()
    if (!ativo || !w) return
    w.postMessage(msg, window.location.origin)
  }

  async function listar(licId: string) {
    if (!ID_VALIDO.test(licId)) return
    try {
      const itens = await colec().getFullList<RegistroAnexo>({
        filter: `lic_id="${licId}"`,
        sort: '-created',
      })
      const anexos: AnexoLista[] = []
      itens.forEach((r) => {
        const a = normalizarAnexo(r)
        if (a) anexos.push(a)
      })
      enviar({ tipo: 'planner.ata.anexos-lista', lic_id: licId, anexos })
    } catch (e) {
      enviar({ tipo: 'planner.ata.anexo-erro', erro: mensagemErro(e) })
    }
  }

  async function anexar(
    licId: string,
    file: unknown,
    quando: string,
    respostaAnexada: ((ok: boolean) => void) | null,
  ) {
    if (!ID_VALIDO.test(licId)) return
    if (!(file instanceof File)) {
      enviar({ tipo: 'planner.ata.anexo-erro', erro: 'Escolha um arquivo do computador.' })
      return
    }
    if (file.size > TAMANHO_MAX) {
      enviar({ tipo: 'planner.ata.anexo-erro', erro: 'Arquivo maior que o limite de 10 MB.' })
      return
    }
    const tipoOk = TIPOS_ACEITOS.has(file.type) || EXTENSOES_ACEITAS.test(file.name)
    if (!tipoOk) {
      enviar({
        tipo: 'planner.ata.anexo-erro',
        erro: 'Tipo não aceito. Use PDF, imagem (PNG/JPG/WebP), DOCX, XLSX, CSV ou TXT.',
      })
      return
    }
    const corpo = new FormData()
    corpo.append('lic_id', licId)
    corpo.append('quem', usuario.nome.slice(0, 200))
    corpo.append('email', usuario.email.slice(0, 200))
    corpo.append('anexado_em', quando || new Date().toISOString())
    corpo.append('tamanho', String(file.size))
    corpo.append('arquivo', file)
    try {
      await colec().create(corpo)
      await listar(licId)
      if (respostaAnexada) respostaAnexada(true)
    } catch (e) {
      enviar({ tipo: 'planner.ata.anexo-erro', erro: mensagemErro(e) })
      if (respostaAnexada) respostaAnexada(false)
    }
  }

  async function excluir(licId: string, anexoId: string) {
    if (!ID_VALIDO.test(licId) || !ID_VALIDO.test(anexoId)) return
    try {
      await colec().delete(anexoId)
    } catch (e) {
      enviar({ tipo: 'planner.ata.anexo-erro', erro: mensagemErro(e) })
    }
    void listar(licId)
  }

  async function baixar(anexoId: string) {
    if (!ID_VALIDO.test(anexoId)) return
    let reg: RegistroAnexo
    try {
      reg = await colec().getOne<RegistroAnexo>(anexoId)
    } catch (e) {
      enviar({ tipo: 'planner.ata.anexo-erro', erro: mensagemErro(e) })
      return
    }
    if (!eDicionario(reg) || !ID_VALIDO.test(texto(reg.id, 80))) {
      enviar({ tipo: 'planner.ata.anexo-erro', erro: 'Anexo não encontrado no servidor.' })
      return
    }
    const nome = nomeDownload(
      texto(Array.isArray(reg.arquivo) ? reg.arquivo[0] : reg.arquivo, 300) || 'anexo',
    )
    const url = urlArquivo(reg)
    if (!url) {
      enviar({ tipo: 'planner.ata.anexo-erro', erro: 'Anexo sem arquivo no servidor.' })
      return
    }
    // Baixa por <a download> em alvo próprio: o navegador não troca de aba.
    const a = document.createElement('a')
    a.href = url
    a.download = nome
    a.target = '_self'
    a.rel = 'noopener'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }

  function aoMensagem(ev: MessageEvent) {
    const w = janela()
    if (!w || ev.source !== w) return
    const d = ev.data
    if (!eDicionario(d) || typeof d.tipo !== 'string') return
    switch (d.tipo) {
      case 'planner.ata.anexos-listar':
        void listar(texto(d.lic_id, 80))
        break
      case 'planner.ata.anexo-enviar': {
        const licId = texto(d.lic_id, 80)
        const quando = texto(d.anexado_em, 40) || new Date().toISOString()
        const arquivos = Array.isArray(d.arquivos) ? d.arquivos : [d.arquivo]
        arquivos.forEach((f) => void anexar(licId, f, quando, null))
        break
      }
      case 'planner.ata.anexo-baixar':
        void baixar(texto(d.anexo_id, 80))
        break
      case 'planner.ata.anexo-excluir':
        void excluir(texto(d.lic_id, 80), texto(d.anexo_id, 80))
        break
    }
  }

  window.addEventListener('message', aoMensagem)
  return () => {
    ativo = false
    window.removeEventListener('message', aoMensagem)
  }
}
