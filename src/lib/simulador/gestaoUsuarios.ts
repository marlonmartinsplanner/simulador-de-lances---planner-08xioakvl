import pb from '@/lib/pocketbase/client'
import type { UsuarioPlanner } from '@/pages/TelaLogin'

/**
 * Ponte da GESTÃO DE USUÁRIOS (master) — painel "Gestão de usuários" do HTML.
 *
 * O HTML envia { tipo: 'planner.usuarios.*' } por postMessage; esta ponte fala
 * com a rota SIGNED do servidor (/backend/v1/usuarios/gestao — hooks
 * gestao-usuarios.pb.js e gestao-excluir-usuario.pb.js, que validam is_master
 * NO SERVIDOR em TODAS as ações: listar, salvar, bloquear, excluir e
 * redefinir-senha (senha nunca volta na resposta nem no log).
 *
 * Confirmação honesta: "salvo" só volta depois da resposta 200 real do
 * servidor — erro chega como planner.usuarios.erro com mensagem em português.
 */

const ID_VALIDO = /^[A-Za-z0-9_-]{1,80}$/

type Dicionario = Record<string, unknown>

interface UsuarioLista {
  id: string
  nome: string
  email: string
  verificado: boolean
  is_master: boolean
  bloqueado: boolean
  ultimo_login: string
  pode_ler: boolean
  pode_editar: boolean
  pode_cadastrar: boolean
  pode_excluir: boolean
}

function eDicionario(v: unknown): v is Dicionario {
  return typeof v === 'object' && v !== null
}

function texto(v: unknown, max: number): string {
  return typeof v === 'string' ? v.slice(0, max) : ''
}

function mensagemErro(e: unknown): string {
  const d = eDicionario(e) ? e : {}
  const resp = eDicionario(d.response) ? (d.response as Dicionario) : {}
  const bruta =
    (typeof resp.message === 'string' && resp.message) ||
    (typeof d.message === 'string' && d.message) ||
    ''
  if (bruta) return bruta.slice(0, 200)
  return 'Falha na gestão de usuários. Verifique a conexão e tente de novo.'
}

/**
 * Liga a ponte de gestão ao iframe. Devolve a função de limpeza.
 */
export function iniciarGestaoUsuarios({
  usuario,
  janela,
}: {
  usuario: UsuarioPlanner
  janela: () => Window | null | undefined
}): () => void {
  let ativo = true

  function enviar(msg: Dicionario) {
    const w = janela()
    if (!ativo || !w) return
    w.postMessage(msg, window.location.origin)
  }

  /**
   * Anuncia ao iframe quem está logado (master? quais permissões?).
   * O painel de gestão do HTML usa isso para aparecer só ao master, e os
   * bloqueios de ação (cadastrar/excluir) dependem do mesmo aviso.
   */
  function anunciarPerfil() {
    const u = (usuario ?? {}) as unknown as Dicionario
    // Campo alinhado com UsuarioPlanner (TelaLogin.tsx): is_master e pode_* têm
    // SEMPRE os valores reais do record `users` — tanto no login fresco quanto
    // na sessão restaurada (App.tsx usa o mesmo usuarioPlannerDeRecord()).
    enviar({
      tipo: 'planner.usuarios.perfil',
      eh_master: u.is_master === true,
      pode_ler: u.pode_ler === true,
      pode_editar: u.pode_editar === true,
      pode_cadastrar: u.pode_cadastrar === true,
      pode_excluir: u.pode_excluir === true,
    })
  }
  anunciarPerfil()

  async function rotaGestao(corpo: Dicionario): Promise<Dicionario> {
    const resp = await pb.send('/backend/v1/usuarios/gestao', {
      method: 'POST',
      body: JSON.stringify(corpo),
    })
    return eDicionario(resp) ? resp : {}
  }

  async function listar() {
    if (!ativo) return
    try {
      const r = await rotaGestao({ acao: 'listar' })
      const brutos = Array.isArray(r.usuarios) ? r.usuarios : []
      const usuarios: UsuarioLista[] = []
      brutos.forEach((u) => {
        if (!eDicionario(u)) return
        const id = texto(u.id, 80)
        if (!ID_VALIDO.test(id)) return
        usuarios.push({
          id,
          nome: texto(u.nome, 200),
          email: texto(u.email, 200),
          verificado: u.verificado === true,
          is_master: u.is_master === true,
          bloqueado: u.bloqueado === true,
          ultimo_login: texto(u.ultimo_login, 40),
          pode_ler: u.pode_ler === true,
          pode_editar: u.pode_editar === true,
          pode_cadastrar: u.pode_cadastrar === true,
          pode_excluir: u.pode_excluir === true,
        })
      })
      enviar({ tipo: 'planner.usuarios.lista', usuarios })
    } catch (e) {
      enviar({ tipo: 'planner.usuarios.erro', erro: mensagemErro(e) })
    }
  }

  async function salvar(d: Dicionario) {
    const id = texto(d.usuario_id, 80)
    if (!ID_VALIDO.test(id)) return
    try {
      await rotaGestao({
        acao: 'salvar',
        usuario_id: id,
        pode_ler: d.pode_ler === true,
        pode_editar: d.pode_editar === true,
        pode_cadastrar: d.pode_cadastrar === true,
        pode_excluir: d.pode_excluir === true,
      })
      enviar({ tipo: 'planner.usuarios.salvo', usuario_id: id })
      void listar()
    } catch (e) {
      enviar({ tipo: 'planner.usuarios.erro', erro: mensagemErro(e), usuario_id: id })
    }
  }

  async function bloquear(d: Dicionario) {
    const id = texto(d.usuario_id, 80)
    if (!ID_VALIDO.test(id)) return
    try {
      await rotaGestao({ acao: 'bloquear', usuario_id: id, bloqueado: d.bloqueado === true })
      enviar({ tipo: 'planner.usuarios.salvo', usuario_id: id })
      void listar()
    } catch (e) {
      enviar({ tipo: 'planner.usuarios.erro', erro: mensagemErro(e), usuario_id: id })
    }
  }

  async function redefinirSenha(d: Dicionario) {
    const id = texto(d.usuario_id, 80)
    const senha = texto(d.nova_senha, 128)
    if (!ID_VALIDO.test(id) || !senha) return
    try {
      // v0.0.87: mesma rota assinada das outras ações — o servidor valida
      // is_master de novo e exige mín. 8 caracteres com letra e número.
      await rotaGestao({ acao: 'redefinir-senha', usuario_id: id, nova_senha: senha })
      enviar({ tipo: 'planner.usuarios.senha-redefinida', usuario_id: id })
    } catch (e) {
      enviar({ tipo: 'planner.usuarios.erro', erro: mensagemErro(e), usuario_id: id })
    }
  }

  async function excluir(id: string) {
    if (!ID_VALIDO.test(id)) return
    try {
      // v0.0.86: exclusão pela MESMA rota assinada das outras ações — o
      // servidor valida is_master explicitamente (antes ia pelo SDK, que
      // dependia só da deleteRule da coleção users).
      await rotaGestao({ acao: 'excluir', usuario_id: id })
      enviar({ tipo: 'planner.usuarios.excluido', usuario_id: id })
      void listar()
    } catch (e) {
      enviar({ tipo: 'planner.usuarios.erro', erro: mensagemErro(e), usuario_id: id })
    }
  }

  function aoMensagem(ev: MessageEvent) {
    const w = janela()
    if (!w || ev.source !== w) return
    const d = ev.data
    if (!eDicionario(d) || typeof d.tipo !== 'string') return
    switch (d.tipo) {
      case 'planner.usuarios.listar':
        void listar()
        break
      case 'planner.usuarios.salvar':
        void salvar(d)
        break
      case 'planner.usuarios.bloquear':
        void bloquear(d)
        break
      case 'planner.usuarios.excluir':
        void excluir(texto(d.usuario_id, 80))
        break
      case 'planner.usuarios.redefinir-senha':
        void redefinirSenha(d)
        break
      /* o HTML pede de novo o perfil (handshake pós-carregamento do iframe) */
      case 'planner.usuarios.quem':
        anunciarPerfil()
        break
    }
  }

  window.addEventListener('message', aoMensagem)
  return () => {
    ativo = false
    window.removeEventListener('message', aoMensagem)
  }
}
