import pb from '@/lib/pocketbase/client'
import type { UsuarioPlanner } from '@/pages/TelaLogin'

/**
 * Ponte da TROCA DA PRÓPRIA SENHA (qualquer usuário logado, v0.0.89).
 *
 * O HTML único envia { tipo: 'planner.minhasenha.*' } por postMessage; esta
 * ponte fala DIRETO com o PocketBase pelo SDK (sem rota nova): update no
 * record autenticado do users com { password, passwordConfirm, oldPassword }.
 * O PocketBase nativo exige a senha atual correta e devolve 400 quando está
 * errada — o erro é mapeado para "✗ A senha atual não está correta.".
 *
 * A migration 0026 abriu a updateRule de users EXATAMENTE para este caso e
 * só para ele: o próprio registro, e nenhum campo além da senha pode ser
 * submetido (name, email, verified, pode_*, is_master, bloqueado...: tudo
 * :isset = false). Cada um só troca a própria senha — nunca um id arbitrário.
 *
 * Confirmação honesta: "ok" só volta depois da resposta real do servidor;
 * a senha NUNCA volta em mensagem, log ou auditoria.
 */

const PREFIXO = 'planner.minhasenha.'

type Dicionario = Record<string, unknown>

function eDicionario(v: unknown): v is Dicionario {
  return typeof v === 'object' && v !== null
}

/** Mensagens de erro do update em pt-BR, sem ecoar nada do que foi digitado. */
function mensagemErro(e: unknown): string {
  if (eDicionario(e)) {
    const status = typeof e.status === 'number' ? e.status : 0
    const resp = eDicionario(e.response) ? (e.response as Dicionario) : {}
    const bruta =
      (typeof resp.message === 'string' && resp.message) ||
      (typeof e.message === 'string' && e.message) ||
      ''
    // 400 com oldPassword marcada = senha atual errada (comportamento nativo).
    if (status === 400) {
      const detalhes = eDicionario(resp.data) ? (resp.data as Dicionario) : {}
      if (eDicionario(detalhes.oldPassword)) {
        return 'A senha atual não está correta.'
      }
      // Senha nova recusada pelas regras do servidor (curta, fraca, igual...).
      if (eDicionario(detalhes.password) && typeof detalhes.password.message === 'string') {
        return String(detalhes.password.message).slice(0, 200)
      }
      if (bruta.toLowerCase().includes('oldpassword')) {
        return 'A senha atual não está correta.'
      }
      if (bruta.toLowerCase().includes('failed to create record')) {
        // 400 genérico do PocketBase: normalmente é a senha atual errada.
        return 'A senha atual não está correta.'
      }
      if (bruta) return bruta.slice(0, 200)
      return 'O servidor recusou a troca de senha. Verifique os dados e tente de novo.'
    }
    if (status === 401) {
      return 'Sua sessão expirou. Entre de novo e tente outra vez.'
    }
    if (bruta) return bruta.slice(0, 200)
  }
  return 'Falha na troca de senha. Verifique a conexão e tente de novo.'
}

/**
 * Liga a ponte ao iframe. Devolve a função de limpeza.
 */
export function iniciarMinhaSenha({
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

  async function trocar(d: Dicionario) {
    const atual = typeof d.senha_atual === 'string' ? d.senha_atual : ''
    const nova = typeof d.nova_senha === 'string' ? d.nova_senha : ''
    // Defesa extra (o HTML já valida antes de enviar): padrão mínimo acordado.
    if (!atual || nova.length < 8 || !/[A-Za-z]/.test(nova) || !/[0-9]/.test(nova)) {
      enviar({
        tipo: PREFIXO + 'erro',
        erro: 'A nova senha deve ter no mínimo 8 caracteres, com letras e números.',
      })
      return
    }
    try {
      // Caminho NATIVO do PocketBase: exige oldPassword correta (400 quando
      // errada) e grava a nova senha hasheada — nada passa por hook próprio.
      await pb.collection('users').update(usuario?.id ?? '', {
        oldPassword: atual,
        password: nova,
        passwordConfirm: nova,
      })
      if (!ativo) return
      enviar({ tipo: PREFIXO + 'ok' })
    } catch (e) {
      if (!ativo) return
      enviar({ tipo: PREFIXO + 'erro', erro: mensagemErro(e) })
    }
  }

  function aoMensagem(ev: MessageEvent) {
    const w = janela()
    if (!w || ev.source !== w) return
    const d = ev.data
    if (!eDicionario(d) || typeof d.tipo !== 'string') return
    switch (d.tipo) {
      case PREFIXO + 'trocar':
        void trocar(d)
        break
      /* handshake pós-carregamento do iframe: anuncia que a ponte existe */
      case PREFIXO + 'quem':
        enviar({ tipo: PREFIXO + 'pronta', t: Date.now() })
        break
    }
  }

  window.addEventListener('message', aoMensagem)
  return () => {
    ativo = false
    window.removeEventListener('message', aoMensagem)
  }
}
