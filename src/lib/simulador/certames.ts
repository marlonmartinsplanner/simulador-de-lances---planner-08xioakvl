import pb from '@/lib/pocketbase/client'
import { extrairTextoPdf } from '@/lib/simulador/leitorPdf'
import type { UsuarioPlanner } from '@/pages/TelaLogin'

/**
 * Ponte da aba Certames: cadastro compartilhado de licitações (estilo ERP).
 *
 * O HTML do simulador envia eventos por postMessage e recebe a lista já
 * pronta; aqui fica toda a leitura/gravação em `sim_certames`, sempre com a
 * sessão do usuário logado. As regras da coleção (migration 0021) exigem
 * usuário autenticado e confirmado, sem filtro de dono — todos os usuários
 * veem os mesmos certames, e fica registrado quem cadastrou.
 */

const ID_VALIDO = /^[A-Za-z0-9_-]{1,80}$/
const CLASSIFICACOES = ['INTERESSE', 'SO_CADASTRO'] as const

type Dicionario = Record<string, unknown>

interface RegistroCertame {
  id: string
  cert_id: string
  nome: string
  classificacao: string
  portal: string
  objeto: string
  orgao: string
  municipio: string
  valor: number
  sessao_em: string
  criada_em: string
  criada_por: string
  criada_por_email: string
}

interface CertameEntrada {
  id: string
  nome: string
  classificacao: string
  portal: string
  objeto: string
  orgao: string
  municipio: string
  valor: number | null
  sessaoEm: string
  criadaEm: string
  cadastradoPor?: string
}

/** postMessage do HTML que carrega o File do edital para a leitura por IA.
    O arquivo vem DENTRO do payload (postParent monta {tipo, arquivo: f}),
    então ele fica em ev.data.arquivo — nunca em ev.arquivo. */
interface MensagemComArquivo {
  data: unknown
}

/** Resposta da leitura por IA: dados do agente ou mensagem de erro clara. */
type RespostaLeitura = (ok: boolean, dados?: Dicionario, erro?: string) => void

function eDicionario(v: unknown): v is Dicionario {
  return typeof v === 'object' && v !== null
}

/** File do edital transportado pela mensagem, quando presente e intacto.
    postMessage preserva objetos File (estruturado), mas só se a origem
    mandou dentro de data — ler do próprio evento nunca funciona. */
function arquivoDaMensagem(ev: unknown): unknown {
  if (!eDicionario(ev)) return undefined
  const data = (ev as Dicionario).data
  if (!eDicionario(data)) return undefined
  const arquivo = (data as Dicionario).arquivo
  return arquivo instanceof File ? arquivo : undefined
}

function texto(v: unknown, max: number): string {
  return typeof v === 'string' ? v.slice(0, max) : ''
}

function classificacaoDe(v: unknown): string {
  return CLASSIFICACOES.includes(texto(v, 20) as (typeof CLASSIFICACOES)[number])
    ? texto(v, 20)
    : 'INTERESSE'
}

function normalizarCertame(raw: unknown): CertameEntrada | null {
  if (!eDicionario(raw)) return null
  const id = texto(raw.id, 80)
  // O HTML envia o nome do certame no campo `certame`; aceitamos também `nome`.
  const nome = (texto(raw.certame, 300) || texto(raw.nome, 300)).trim()
  if (!ID_VALIDO.test(id) || !nome) return null
  return {
    id,
    nome,
    // Autoria vinda do próprio HTML (quando existente); senão o servidor usa o usuário logado.
    cadastradoPor:
      texto(raw.criada_por, 200).trim() || texto(raw.cadastradoPor, 200).trim() || undefined,
    classificacao: classificacaoDe(raw.classificacao),
    portal: texto(raw.portal, 300),
    objeto: texto(raw.objeto, 2000),
    orgao: texto(raw.orgao, 300),
    municipio: texto(raw.municipio, 200),
    valor: typeof raw.valor === 'number' && isFinite(raw.valor) ? raw.valor : null,
    sessaoEm: texto(raw.sessaoEm, 40),
    criadaEm: texto(raw.criadaEm, 40) || new Date().toISOString(),
  }
}

/**
 * Liga a ponte de certames ao iframe. Devolve a função de limpeza.
 * `janela` devolve o contentWindow do iframe.
 */
export function iniciarCertames({
  usuario,
  janela,
}: {
  usuario: UsuarioPlanner
  janela: () => Window | null | undefined
}): () => void {
  let ativo = true
  const pendentes = new Map<string, ReturnType<typeof setTimeout>>()
  const ultimoEnviado = new Map<string, string>()
  const colec = () => pb.collection('sim_certames')

  function enviar(msg: Dicionario) {
    const w = janela()
    if (!ativo || !w) return
    w.postMessage(msg, window.location.origin)
  }

  async function listarCertames() {
    if (!ativo) return
    try {
      const itens = await colec().getFullList<RegistroCertame>({ sort: '-criada_em' })
      const ids = new Set(itens.map((r) => r.cert_id))
      Array.from(ultimoEnviado.keys()).forEach((k) => {
        if (!ids.has(k)) ultimoEnviado.delete(k)
      })
      enviar({
        tipo: 'planner.certames.lista',
        certames: itens.map((r) => ({
          id: r.cert_id,
          // Formato que o HTML renderiza: `certame` e `cadastradoPor`.
          certame: r.nome,
          cadastradoPor: r.criada_por,
          // Campos anteriores mantidos para compatibilidade.
          nome: r.nome,
          classificacao: r.classificacao,
          portal: r.portal,
          objeto: r.objeto,
          orgao: r.orgao,
          municipio: r.municipio,
          valor: r.valor,
          sessaoEm: r.sessao_em,
          criadaEm: r.criada_em,
          criadaPor: r.criada_por,
          criadaPorEmail: r.criada_por_email,
        })),
      })
    } catch {
      // Sem rede ou sessão: a próxima recarga tenta de novo.
    }
  }

  async function salvarCertame(cert: CertameEntrada) {
    const chave = JSON.stringify(cert)
    if (ultimoEnviado.get(cert.id) === chave) {
      enviar({ tipo: 'planner.certame.salvo', certame_id: cert.id })
      return
    }
    try {
      let existente: RegistroCertame | null = null
      try {
        existente = await colec().getFirstListItem<RegistroCertame>(`cert_id="${cert.id}"`)
      } catch (e) {
        if (!eDicionario(e) || e.status !== 404) throw e
      }
      const comum = {
        nome: cert.nome,
        classificacao: cert.classificacao,
        portal: cert.portal,
        objeto: cert.objeto,
        orgao: cert.orgao,
        municipio: cert.municipio,
        valor: cert.valor,
        sessao_em: cert.sessaoEm,
      }
      if (existente) {
        await colec().update(existente.id, comum)
      } else {
        await colec().create({
          cert_id: cert.id,
          ...comum,
          criada_em: cert.criadaEm,
          criada_por: (cert.cadastradoPor || usuario.nome).slice(0, 200),
          criada_por_email: usuario.email.slice(0, 200),
        })
      }
      ultimoEnviado.set(cert.id, chave)
      // Confirmação verdadeira: o HTML só mostra "salvo" depois disto.
      enviar({ tipo: 'planner.certame.salvo', certame_id: cert.id })
      void listarCertames()
    } catch (e) {
      // Falha real no servidor/rede: o HTML recebe o motivo e NUNCA mostra "✓ salvo".
      enviar({ tipo: 'planner.certame.erro', erro: mensagemCertame(e) })
    }
  }

  async function excluirCertame(certId: string) {
    if (!ID_VALIDO.test(certId)) return
    try {
      const reg = await colec().getFirstListItem<RegistroCertame>(`cert_id="${certId}"`)
      await colec().delete(reg.id)
    } catch {
      // Já removido por outro usuário ou sem rede.
    }
    void listarCertames()
  }

  function aoMensagem(ev: MessageEvent) {
    const w = janela()
    if (!w || ev.source !== w) return
    const d = ev.data
    if (!eDicionario(d) || typeof d.tipo !== 'string') return
    switch (d.tipo) {
      case 'planner.pronto':
        void listarCertames()
        break
      case 'planner.certame.salvar': {
        const cert = normalizarCertame(d.certame)
        if (!cert) {
          enviar({
            tipo: 'planner.certame.erro',
            erro: 'Dados do certame incompletos: informe pelo menos o Nº do certame.',
          })
          break
        }
        const antes = pendentes.get(cert.id)
        if (antes) clearTimeout(antes)
        pendentes.set(
          cert.id,
          setTimeout(() => {
            pendentes.delete(cert.id)
            void salvarCertame(cert)
          }, 700),
        )
        break
      }
      case 'planner.certame.excluir':
        void excluirCertame(texto(d.certame_id, 80))
        break
      // v0.0.112 — troca rápida INTERESSE ⇄ SÓ CADASTRO no card do certame.
      case 'planner.certame.classificar':
        void classificarCertame(texto(d.certame_id, 80), classificacaoDe(d.classificacao))
        break
      case 'planner.certame.ler-edital':
        void lerEditalPorIa(ev)
        break
      // IA do edital na JANELA da licitação (etapa 2 · EDITAL): mesmo
      // processamento (pdf.js + rota do agente), resposta própria.
      case 'planner.licitacao.ler-edital':
        void lerEditalJanela(ev)
        break
    }
  }

  /** v0.0.112 — grava a classificação (INTERESSE/SO_CADASTRO) do certame e
     devolve a lista atualizada. Falha silenciosa: a recarga recompõe a lista. */
  async function classificarCertame(id: string, cls: string): Promise<void> {
    if (!ID_VALIDO.test(id)) return
    try {
      const reg = await colec().getFirstListItem<RegistroCertame>(`cert_id="${id}"`)
      await colec().update(reg.id, { classificacao: cls })
    } catch {
      // Já removido por outro usuário ou sem rede: a recarga recompõe a lista.
    }
    void listarCertames()
  }

  /** Mensagem honesta de falha de salvamento, em português, para o certAviso. */
  function mensagemCertame(e: unknown): string {
    const d = eDicionario(e) ? e : {}
    const resp = eDicionario(d.response) ? (d.response as Dicionario) : {}
    const bruta =
      (typeof resp.message === 'string' && resp.message) ||
      (typeof d.message === 'string' && d.message) ||
      ''
    if (/verification required|Only superusers/i.test(bruta))
      return 'Sessão sem permissão para salvar (conta não confirmada?). Refaça o login.'
    if (bruta) return 'O servidor recusou o salvamento: ' + bruta.slice(0, 160)
    return 'Falha ao salvar o certame no servidor. Verifique a conexão e tente de novo.'
  }

  /** IA do edital da ABA CERTAMES: valida, extrai o texto e responde na fila dela. */
  async function lerEditalPorIa(ev: MensagemComArquivo) {
    await processarEdital(arquivoDaMensagem(ev), (ok, dados, erro) =>
      enviar({
        tipo: 'planner.certame.edital-lido',
        ok,
        ...(ok ? { dados } : {}),
        ...(erro ? { erro } : {}),
      }),
    )
  }

  /** IA do edital na JANELA da licitação: MESMA validação/extração/rota,
     resposta na fila da janela (planner.licitacao.edital-lido). Nada é
     salvo no servidor — a IA só devolve os campos para o formulário. */
  async function lerEditalJanela(ev: MensagemComArquivo) {
    await processarEdital(arquivoDaMensagem(ev), (ok, dados, erro) =>
      enviar({
        tipo: 'planner.licitacao.edital-lido',
        ok,
        ...(ok ? { dados } : {}),
        ...(erro ? { erro } : {}),
      }),
    )
  }

  /** Núcleo comum das duas leituras por IA (Certames e janela da licitação). */
  async function processarEdital(arquivo: unknown, resposta: RespostaLeitura): Promise<void> {
    try {
      if (!(arquivo instanceof File)) {
        resposta(false, undefined, 'Escolha o arquivo do edital (.pdf) antes de ler.')
        return
      }
      const nomeBaixo = arquivo.name.toLowerCase()
      const ehPdf = arquivo.type === 'application/pdf' || nomeBaixo.endsWith('.pdf')
      if (!ehPdf) {
        resposta(false, undefined, 'Formato não suportado: escolha o PDF do edital.')
        return
      }
      if (arquivo.size > 25 * 1024 * 1024) {
        resposta(false, undefined, 'PDF muito grande (máximo 25 MB).')
        return
      }
      const { texto } = await extrairTextoPdf(arquivo, janela())
      if (texto.length < 200) {
        resposta(false, undefined, 'O PDF tem pouco texto para leitura (mínimo 200 caracteres).')
        return
      }
      const resp = await pb.send('/backend/v1/certames/ler-edital', {
        method: 'POST',
        body: JSON.stringify({ texto }),
      })
      if (!eDicionario(resp)) {
        resposta(false, undefined, 'Resposta inesperada da leitura por IA. Tente de novo.')
        return
      }
      resposta(true, resp)
    } catch (e) {
      resposta(false, undefined, mensagemErro(e))
    }
  }

  function mensagemErro(e: unknown): string {
    const d = eDicionario(e) ? e : {}
    const resp = eDicionario(d.response) ? (d.response as Dicionario) : {}
    const bruta =
      (typeof resp.message === 'string' && resp.message) ||
      (typeof d.message === 'string' && d.message) ||
      ''
    if (bruta) return bruta.slice(0, 200)
    return 'Falha ao ler o edital. Verifique a conexão e tente de novo.'
  }

  function recarregar() {
    void listarCertames()
  }

  window.addEventListener('message', aoMensagem)
  window.addEventListener('focus', recarregar)
  const relogio = window.setInterval(recarregar, 30_000)
  colec()
    .subscribe('*', () => void listarCertames())
    .catch(() => {
      // Sem tempo real: a recarga por intervalo cobre.
    })

  return () => {
    ativo = false
    window.removeEventListener('message', aoMensagem)
    window.removeEventListener('focus', recarregar)
    window.clearInterval(relogio)
    pendentes.forEach((t) => clearTimeout(t))
    pendentes.clear()
    colec()
      .unsubscribe()
      .catch(() => {})
  }
}
