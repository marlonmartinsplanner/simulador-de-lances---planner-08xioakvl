import pb from '@/lib/pocketbase/client'
import { iniciarMinhaSenha } from './minhaSenha'
import { iniciarCertames } from '@/lib/simulador/certames'
import { iniciarGestaoUsuarios } from '@/lib/simulador/gestaoUsuarios'
import { iniciarAtaAnexos } from '@/lib/simulador/ataAnexos'
import type { UsuarioPlanner } from '@/pages/TelaLogin'

/**
 * Ponte entre o simulador (iframe com o HTML único) e o servidor compartilhado.
 *
 * O HTML não tem cliente do PocketBase: ele envia eventos por postMessage e
 * recebe as listas já prontas. Aqui fica toda a leitura/gravação em
 * `sim_licitacoes` e `sim_auditoria`, sempre com a sessão do usuário logado
 * (regras: somente usuários autenticados).
 *
 * O campo `estado` de sim_licitacoes guarda o CONTEÚDO completo das abas por
 * licitação (checklist marcado, dados do edital, parâmetros e etapa atual) —
 * é ele que faz dois usuários verem a mesma licitação igual, em vez de cada um
 * ver o que está no próprio navegador.
 *
 * Tempo real: subscrição SSE nas duas coleções. Se ela cair, a recarga por
 * intervalo e ao focar a janela mantém a lista atualizada.
 */

const ID_VALIDO = /^[A-Za-z0-9_-]{1,80}$/
const INTERVALO_RECARGA_MS = 30_000
const ESPERA_SALVAR_MS = 700

type Dicionario = Record<string, unknown>

interface RegistroLic {
  id: string
  lic_id: string
  nome: string
  snapshot: unknown
  estado: unknown
  criada_em: string
  criada_por: string
  criada_por_email: string
}

interface RegistroAud {
  id: string
  evento_id: string
  quando: string
  quem: string
  email: string
  licitacao: string
  local: string
  acao: string
  detalhe: string
}

interface LicEntrada {
  id: string
  nome: string
  criadaEm: string
  snapshot: unknown
  estado?: unknown
}

function eDicionario(v: unknown): v is Dicionario {
  return typeof v === 'object' && v !== null
}

function texto(v: unknown, max: number): string {
  return typeof v === 'string' ? v.slice(0, max) : ''
}

function numero(v: unknown): number | null {
  return typeof v === 'number' && isFinite(v) ? v : null
}

function gerarId(): string {
  return `ev_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
}

function ehNaoEncontrado(e: unknown): boolean {
  return eDicionario(e) && e.status === 404
}

function normalizarLic(raw: unknown): LicEntrada | null {
  if (!eDicionario(raw)) return null
  const id = texto(raw.id, 80)
  const nome = texto(raw.nome, 300).trim()
  if (!ID_VALIDO.test(id) || !nome) return null
  return {
    id,
    nome,
    criadaEm: texto(raw.criadaEm, 40),
    snapshot: raw.snapshot ?? null,
    estado: raw.estado ?? null,
  }
}

/**
 * Liga a ponte ao iframe. Devolve a função de limpeza (remove ouvintes,
 * temporizadores e subscrições). `janela` devolve o contentWindow do iframe.
 */
export function iniciarCompartilhado({
  usuario,
  janela,
}: {
  usuario: UsuarioPlanner
  janela: () => Window | null | undefined
}): () => void {
  let ativo = true
  const pendentes = new Map<string, ReturnType<typeof setTimeout>>()
  // Última versão (nome + snapshot + estado) enviada por licitação: evita
  // gravar de novo quando o simulador chama salvar sem nenhuma mudança real.
  const ultimoEnviado = new Map<string, string>()
  const colecLics = () => pb.collection('sim_licitacoes')
  const colecAud = () => pb.collection('sim_auditoria')
  const pararCertames = iniciarCertames({ usuario, janela })
  // Gestão de usuários (master): rota assinada valida is_master no servidor —
  // para não-master a ponte só responde erro quando o painel pedir a lista.
  const pararGestao = iniciarGestaoUsuarios({ usuario, janela })
  // Minha senha (qualquer usuário logado): troca da PRÓPRIA senha pelo SDK
  // nativo (oldPassword) — migration 0026 abriu a updateRule só para isso.
  const pararMinhaSenha = iniciarMinhaSenha({ usuario, janela })
  // Anexos da ata (v0.0.111): coleção sim_ata_anexos, arquivo pela API nativa
  // de arquivos do PocketBase — upload/lista/download/exclusão via postMessage.
  const pararAnexos = iniciarAtaAnexos({ usuario, janela })

  function enviar(msg: Dicionario) {
    const w = janela()
    if (!ativo || !w) return
    w.postMessage(msg, window.location.origin)
  }

  async function listarLics() {
    if (!ativo) return
    try {
      const itens = await colecLics().getFullList<RegistroLic>({ sort: '-updated' })
      const ids = new Set(itens.map((r) => r.lic_id))
      // Se alguém excluiu uma licitação, esquece a última versão enviada para
      // que um novo salvamento dela volte a gravar.
      Array.from(ultimoEnviado.keys()).forEach((k) => {
        if (!ids.has(k)) ultimoEnviado.delete(k)
      })
      enviar({
        tipo: 'planner.licitacoes.lista',
        lics: itens.map((r) => ({
          id: r.lic_id,
          nome: r.nome,
          criadaEm: r.criada_em,
          criadaPor: r.criada_por,
          criadaPorEmail: r.criada_por_email,
          snapshot: r.snapshot,
          estado: r.estado,
        })),
      })
    } catch {
      // Sem rede ou sessão: a próxima recarga tenta de novo.
    }
  }

  async function listarAud() {
    if (!ativo) return
    try {
      const pagina = await colecAud().getList<RegistroAud>(1, 300, { sort: '-quando' })
      enviar({
        tipo: 'planner.auditoria.lista',
        eventos: pagina.items.map((r) => ({
          id: r.evento_id,
          quando: r.quando,
          quem: r.quem,
          email: r.email,
          licitacao: r.licitacao,
          local: r.local,
          acao: r.acao,
          detalhe: r.detalhe,
        })),
      })
      // Painel Histórico e Acompanhamento compartilhado: disputas salvas por
      // qualquer usuário, com quem salvou e a data.
      const disputas = pagina.items
        .filter((r) => r.acao === 'Salvou disputa da licitação')
        .slice(0, 200)
        .map((r) => {
          let valorPlanejado: number | null = null
          let resultado = ''
          if (typeof r.detalhe === 'string') {
            // detalhe chega como texto; o HTML decodifica o payload em JSON
            try {
              const p = JSON.parse(String(r.detalhe)) as Dicionario
              valorPlanejado = numero(p.valorPlanejado)
              resultado = texto(p.resultado, 40)
            } catch {
              // detalhe antigo (texto livre): fica sem valor no painel
            }
          }
          return {
            quando: r.quando,
            quem: r.quem,
            email: r.email,
            licitacao: r.licitacao,
            resultado,
            valorPlanejado,
          }
        })
      enviar({ tipo: 'planner.disputas.lista', disputas })
    } catch {
      // Sem rede ou sessão: a próxima recarga tenta de novo.
    }
  }

  async function registrarEvento(raw: unknown) {
    if (!eDicionario(raw)) return
    const acao = texto(raw.acao, 300)
    if (!acao) return
    try {
      await colecAud().create({
        evento_id: texto(raw.id, 80) || gerarId(),
        quando: texto(raw.quando, 40) || new Date().toISOString(),
        // Autoria vem da sessão do servidor, não do campo livre da aba Auditoria.
        quem: usuario.nome.slice(0, 300),
        email: usuario.email.slice(0, 200),
        licitacao: texto(raw.licitacao, 300),
        local: texto(raw.local, 100),
        acao,
        detalhe: texto(raw.detalhe, 1000),
      })
      // Atualiza já o Painel Histórico com o evento recém-gravado.
      void listarAud()
    } catch {
      // Falha ao gravar o evento não deve travar o simulador.
    }
  }

  async function salvarLic(lic: LicEntrada) {
    const chave = JSON.stringify([lic.nome, lic.snapshot, lic.estado])
    if (ultimoEnviado.get(lic.id) === chave) {
      // Já está no servidor com esta versão: confirma para o botão de salvar.
      enviar({ tipo: 'planner.licitacao.salva', lic_id: lic.id })
      return
    }
    try {
      let existente: RegistroLic | null = null
      try {
        existente = await colecLics().getFirstListItem<RegistroLic>(`lic_id="${lic.id}"`)
      } catch (e) {
        if (!ehNaoEncontrado(e)) throw e
      }
      if (existente) {
        await colecLics().update(existente.id, {
          nome: lic.nome,
          snapshot: lic.snapshot,
          estado: lic.estado ?? null,
        })
      } else {
        await colecLics().create({
          lic_id: lic.id,
          nome: lic.nome,
          snapshot: lic.snapshot,
          estado: lic.estado ?? null,
          criada_em: lic.criadaEm,
          criada_por: usuario.nome.slice(0, 200),
          criada_por_email: usuario.email.slice(0, 200),
        })
        await registrarEvento({
          quando: new Date().toISOString(),
          licitacao: lic.nome,
          local: 'Início',
          acao: 'Salvou licitação compartilhada',
          detalhe: '',
        })
      }
      ultimoEnviado.set(lic.id, chave)
      // Confirmação verdadeira: o HTML só mostra "salva" depois disto.
      enviar({ tipo: 'planner.licitacao.salva', lic_id: lic.id })
      void listarLics()
      void listarAud()
    } catch {
      // Falha de rede: a próxima alteração da licitação tenta de novo.
    }
  }

  async function carregarEstado(licId: string) {
    // Uma licitação recém-criada só chega ao servidor DEPOIS da espera de
    // salvar (ESPERA_SALVAR_MS). Se o clique em Abrir/Iniciar vence essa
    // corrida, o GET devolve 404 sem que a licitação tenha sido excluída —
    // então um 404 é repetido UMA vez antes de declarar existe:false.
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      try {
        const reg = await colecLics().getFirstListItem<RegistroLic>(`lic_id="${licId}"`)
        enviar({
          tipo: 'planner.licitacao.estado',
          lic_id: reg.lic_id,
          nome: reg.nome,
          estado: reg.estado ?? null,
          criadaPor: reg.criada_por,
        })
        return
      } catch (e) {
        if (!ehNaoEncontrado(e)) {
          // Sem rede ou sessão: o HTML resolve pela espera de 4s da abertura.
          return
        }
        if (tentativa === 0) await new Promise((r) => setTimeout(r, 1_000))
      }
    }
    // O servidor confirmou DUAS vezes: NÃO existe registro desta licitação.
    // Resposta explícita (existe:false) para o HTML distinguir "não existe"
    // de "ainda carregando" — a abertura pendente mostra o aviso na hora.
    enviar({ tipo: 'planner.licitacao.estado', lic_id: licId, existe: false })
  }

  function agendarSalvar(raw: unknown) {
    const lic = normalizarLic(raw)
    if (!lic) return
    const antes = pendentes.get(lic.id)
    if (antes) clearTimeout(antes)
    pendentes.set(
      lic.id,
      setTimeout(() => {
        pendentes.delete(lic.id)
        void salvarLic(lic)
      }, ESPERA_SALVAR_MS),
    )
  }

  async function excluirLic(licId: string) {
    if (!ID_VALIDO.test(licId)) return
    try {
      const reg = await colecLics().getFirstListItem<RegistroLic>(`lic_id="${licId}"`)
      await colecLics().delete(reg.id)
      await registrarEvento({
        quando: new Date().toISOString(),
        licitacao: reg.nome,
        local: 'Início',
        acao: 'Excluiu licitação compartilhada',
        detalhe: '',
      })
    } catch {
      // Já removida por outro usuário ou sem rede: a lista é recarregada abaixo.
    }
    void listarLics()
  }

  function aoMensagem(ev: MessageEvent) {
    const w = janela()
    if (!w || ev.source !== w) return
    const d = ev.data
    if (!eDicionario(d) || typeof d.tipo !== 'string') return
    switch (d.tipo) {
      case 'planner.pronto':
        enviar({ tipo: 'planner.usuario', nome: usuario.nome, email: usuario.email })
        void listarLics()
        void listarAud()
        break
      case 'planner.licitacao.salvar':
        agendarSalvar(d.lic)
        break
      case 'planner.licitacao.carregar': {
        // HTML pede o estado completo de uma licitação: devolve direto do
        // servidor (getFirstListItem por lic_id). A resposta chega como
        // planner.licitacao.estado e o HTML aplica o conteúdo das abas.
        const licId = texto(d.lic_id, 80)
        if (!ID_VALIDO.test(licId)) break
        void carregarEstado(licId)
        break
      }
      case 'planner.licitacao.excluir':
        void excluirLic(texto(d.lic_id, 80))
        break
      case 'planner.evento':
        void registrarEvento(d.evento)
        break
    }
  }

  function recarregar() {
    void listarLics()
    void listarAud()
  }

  window.addEventListener('message', aoMensagem)
  window.addEventListener('focus', recarregar)
  const relogio = window.setInterval(recarregar, INTERVALO_RECARGA_MS)
  colecLics()
    .subscribe('*', () => void listarLics())
    .catch(() => {
      // Sem tempo real: a recarga por intervalo cobre.
    })
  colecAud()
    .subscribe('*', () => void listarAud())
    .catch(() => {
      // Sem tempo real: a recarga por intervalo cobre.
    })

  return () => {
    ativo = false
    pararCertames()
    pararGestao()
    pararMinhaSenha()
    pararAnexos()
    window.removeEventListener('message', aoMensagem)
    window.removeEventListener('focus', recarregar)
    window.clearInterval(relogio)
    pendentes.forEach((t) => clearTimeout(t))
    pendentes.clear()
    colecLics()
      .unsubscribe()
      .catch(() => {})
    colecAud()
      .unsubscribe()
      .catch(() => {})
  }
}
