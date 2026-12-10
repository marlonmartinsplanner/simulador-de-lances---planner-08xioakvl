import { useId, useState } from 'react'
import { toast } from 'sonner'
import { ClientResponseError } from 'pocketbase'
import { z } from 'zod'
import { Eye, EyeOff, Loader2, MailCheck } from 'lucide-react'

import pb from '@/lib/pocketbase/client'
// Imagens institucionais (as MESMAS usadas no topo do simulador em Simulador.tsx).
import bannerPlanner from '@/assets/fundodiagramadaplanner-9461b.png'
import logoPlanner from '@/assets/construtora-planner-engenharia-2c11f.png'
import { extractFieldErrors, ehFalhaRede, getErrorMessage } from '@/lib/pocketbase/errors'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { BotaoEsqueciSenha } from '@/components/auth/BotaoEsqueciSenha'

const DOMINIO = 'construtoraplanner.com.br'

/**
 * Objeto de usuário entregue ao app (Simulador → pontes postMessage).
 *
 * ⚠ NOMES DE CAMPO — MESMOS NOMES DO RECORD `users` DO POCKETBASE:
 *   is_master, pode_ler, pode_editar, pode_cadastrar, pode_excluir.
 *   A ponte de gestão (src/lib/simulador/gestaoUsuarios.ts) lê EXATAMENTE
 *   esses nomes em anunciarPerfil() (planner.usuarios.perfil). Se mudar aqui,
 *   muda lá também — os dois lados têm de ler o MESMO nome de campo, senão o
 *   master para de ver a aba "Gestão de usuários" (bug da v0.0.83).
 */
export interface UsuarioPlanner {
  id: string
  nome: string
  email: string
  /** true quando o usuário é o MASTER (gerencia permissões dos demais). */
  ehMaster?: boolean
  /** true quando o usuário é o MASTER — mesmo valor do campo `is_master` do record. */
  is_master?: boolean
  /** Permissões reais do record `users` (mig. 0024). undefined = sem permissão. */
  pode_ler?: boolean
  pode_editar?: boolean
  pode_cadastrar?: boolean
  pode_excluir?: boolean
}

/** Campos de perfil do record `users` lidos de forma segura (SDK ou plano). */
function campoDoRecord(r: unknown, campo: string): unknown {
  const qualquer = r as { get?: (c: string) => unknown } | null | undefined
  if (qualquer && typeof qualquer.get === 'function') return qualquer.get(campo)
  if (qualquer && typeof qualquer === 'object') {
    return (qualquer as Record<string, unknown>)[campo]
  }
  return undefined
}

/**
 * Monta o UsuarioPlanner a partir do record autenticado do PocketBase,
 * copiando os valores REAIS de is_master e das permissões pode_*.
 * Usada no login fresco (TelaLogin) e na sessão restaurada (App.authRefresh) —
 * os dois caminhos entregam o MESMO objeto ao simulador.
 */
export function usuarioPlannerDeRecord(r: unknown, emailFallback: string): UsuarioPlanner {
  const rec = (r ?? {}) as { id?: unknown; email?: unknown; name?: unknown }
  const id = typeof rec.id === 'string' ? rec.id : ''
  if (!id) {
    // Sem record no 200: sessão existe (authStore válido), entra assim mesmo.
    // Master sai false (seguro) — o fallback não tem de onde ler permissões.
    return { id: '', nome: '', email: emailFallback }
  }
  const email = typeof rec.email === 'string' ? rec.email : emailFallback
  const nomeBruto = campoDoRecord(r, 'name')
  const nome =
    typeof nomeBruto === 'string' && nomeBruto ? nomeBruto : email.split('@')[0] || 'Usuário'
  const isMaster = campoDoRecord(r, 'is_master') === true
  const permissao = (campo: string) => campoDoRecord(r, campo) === true
  return {
    id,
    nome,
    email,
    ehMaster: isMaster,
    is_master: isMaster,
    pode_ler: permissao('pode_ler'),
    pode_editar: permissao('pode_editar'),
    pode_cadastrar: permissao('pode_cadastrar'),
    pode_excluir: permissao('pode_excluir'),
  }
}

function eEmailPlanner(email: string): boolean {
  return email.trim().toLowerCase().split('@').pop() === DOMINIO
}

const schemaEntrar = z.object({
  email: z
    .string()
    .min(1, 'Informe o e-mail')
    .email('Informe um e-mail no formato nome@exemplo.com'),
  senha: z.string().min(1, 'Informe a senha'),
})

const schemaCadastro = schemaEntrar.extend({
  nome: z.string().min(1, 'Informe o nome completo'),
  email: z
    .string()
    .min(1, 'Informe o e-mail')
    .email('Informe um e-mail no formato nome@exemplo.com')
    .refine((v) => eEmailPlanner(v), {
      message: `Somente e-mails com o domínio @${DOMINIO} podem se cadastrar.`,
    }),
  senha: z.string().min(8, 'A senha deve ter no mínimo 8 caracteres'),
})

type Campos = { nome: string; email: string; senha: string }
type Erros = Partial<Record<keyof Campos, string>>

const CAMPOS_VAZIOS: Campos = { nome: '', email: '', senha: '' }

/**
 * Estado da tela "Confirme seu e-mail": aparece depois do cadastro (e também
 * quando um login cai porque a conta ainda não está confirmada). Guarda o
 * e-mail para o botão "Reenviar e-mail de confirmação".
 */
type Tela =
  | { tipo: 'formulario' }
  // Após o CREATE retornar SUCESSO (conta criada de fato): aí sim "enviamos
  // um link" é verdade e a tela "Confirme seu e-mail" pode aparecer.
  | { tipo: 'confirmar'; email: string }
  // Create FALHOU por e-mail duplicado: fica no formulário, com o erro no
  // campo, e oferece o reenvio da confirmação para a conta já existente
  // (requestVerification funciona para conta criada e ainda não confirmada).
  | { tipo: 'reenvio_disponivel'; email: string }

/**
 * Tela de login/cadastro exibida antes do simulador. Estilo institucional Planner:
 * split-screen — painel visual com o banner institucional de um lado e o
 * formulário em card branco do outro; no celular empilha (logo, banner fino,
 * formulário).
 *
 * Os campos são CONTROLADOS (value/onChange no state do React), sem biblioteca de
 * formulário entre o teclado e o valor: cada tecla digitada passa direto para o
 * campo — não há nada que possa prender foco, bloquear digitação ou resetar o
 * valor enquanto o usuário escreve. A validação (zod) roda só no envio.
 *
 * Confirmação de e-mail real: a conta nasce não verificada e o PocketBase envia
 * o e-mail de confirmação no cadastro; o login só passa para contas verificadas
 * (onlyVerified na coleção users). Quando o login falha por conta não
 * confirmada, mostra a tela "Confirme seu e-mail" com botão de reenvio
 * (pb.collection('users').requestVerification(email)).
 */
export default function TelaLogin({ onEntrou }: { onEntrou: (u: UsuarioPlanner) => void }) {
  const [modo, setModo] = useState<'entrar' | 'cadastrar'>('entrar')
  const [verSenha, setVerSenha] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [reenviando, setReenviando] = useState(false)
  const [campos, setCampos] = useState<Campos>(CAMPOS_VAZIOS)
  const [erros, setErros] = useState<Erros>({})
  const [tela, setTela] = useState<Tela>({ tipo: 'formulario' })

  const idNome = useId()
  const idEmail = useId()
  const idSenha = useId()

  function trocarModo(m: 'entrar' | 'cadastrar') {
    setModo(m)
    setErros({})
    setVerSenha(false)
    setTela({ tipo: 'formulario' })
  }

  function definir(campo: keyof Campos, valor: string) {
    setCampos((c) => ({ ...c, [campo]: valor }))
    // Apaga o erro do campo assim que o usuário começa a corrigi-lo.
    setErros((e) => (e[campo] ? { ...e, [campo]: undefined } : e))
    // Corrigiu algo no formulário? O aviso de duplicado (que guarda o e-mail
    // antigo) deixa de fazer sentido — volta para o formulário "limpo".
    setTela((t) => (t.tipo !== 'formulario' ? { tipo: 'formulario' } : t))
  }

  /** Envia o e-mail de confirmação do PocketBase para o e-mail informado. */
  async function reenviarConfirmacao(email: string) {
    if (reenviando) return
    setReenviando(true)
    try {
      await pb.collection('users').requestVerification(email)
      toast.success(`E-mail de confirmação enviado para ${email}. Se não aparecer, confira o spam.`)
    } catch (err) {
      // Não revela se o e-mail existe ou não; o usuário tentará de novo.
      // Resposta HTTP com status = o SERVIDOR respondeu; aviso de CONEXÃO
      // apenas para falha de rede de verdade — ver ehFalhaRede().
      toast.error(
        ehFalhaRede(err)
          ? 'Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.'
          : 'Não foi possível reenviar agora. Confira o e-mail digitado e tente novamente.',
      )
    } finally {
      setReenviando(false)
    }
  }

  async function aoEnviar(ev: React.FormEvent) {
    ev.preventDefault()
    if (enviando) return

    // v0.0.45: limpa SEMPRE o erro antigo antes de uma nova tentativa. Sem
    // isto, o toast de "senha incorreta" de uma tentativa anterior ficava
    // visível (~5s) enquanto o login 200 seguinte abria o simulador — o
    // usuário lia "E-mail ou senha incorretos." DEPOIS de entrar com
    // credenciais certas (os logs mostram tentativas em rajada de 3 em 12s).
    // dismiss() mata também toasts antigos de outros handlers.
    toast.dismiss()

    const ehCadastro = modo === 'cadastrar'
    const base = { email: campos.email.trim(), senha: campos.senha }
    const parsed = ehCadastro
      ? schemaCadastro.safeParse({ ...base, nome: campos.nome.trim() })
      : schemaEntrar.safeParse(base)

    if (!parsed.success) {
      const novos: Erros = {}
      for (const item of parsed.error.issues) {
        const campo = item.path[0] as keyof Campos | undefined
        if (campo && !novos[campo]) novos[campo] = item.message
      }
      setErros(novos)
      return
    }
    const dados = parsed.data as z.infer<typeof schemaCadastro>

    setEnviando(true)
    try {
      if (ehCadastro) {
        await pb.collection('users').create({
          name: dados.nome,
          email: dados.email,
          password: dados.senha,
          passwordConfirm: dados.senha,
        })
        // Conta criada e NÃO verificada. O PocketBase NÃO envia e-mail de
        // confirmação no create — o envio só acontece no endpoint público
        // request-verification (fonte: docs PocketBase, record_auth_verification_request.go).
        // Disparamos aqui para o e-mail chegar sem o usuário precisar clicar
        // em "Reenviar". Mostra a tela "Confirme seu e-mail" — sem logar.
        try {
          await pb.collection('users').requestVerification(dados.email)
        } catch {
          // Falha no envio não invalida a conta criada: a tela "Confirme seu
          // e-mail" continua com o botão de reenvio para tentar de novo.
        }
        setTela({ tipo: 'confirmar', email: dados.email })
        return
      }

      const auth = await pb.collection('users').authWithPassword(dados.email, base.senha)
      // v0.0.45: a partir daqui o LOGIN JÁ FOI 200 — o token está no authStore
      // (o SDK grava antes de resolver a promessa). Qualquer exceção abaixo é
      // LOCAL (leitura do record, render) e tem catch PRÓPRIO: JAMAIS pode cair
      // no catch de credencial e virar "E-mail ou senha incorretos." — era
      // exatamente isso que o catch único fazia: um erro pós-sucesso exibia a
      // mensagem de senha errada e fazia um login 200 parecer falha de senha.
      try {
        // v0.0.83: usa o MESMO helper da sessão restaurada (App.tsx) — copia os
        // valores reais de is_master e pode_* do record para o objeto entregue
        // ao app. Antes, só `ehMaster` ia (sem is_master nem pode_*), e a ponte
        // de gestão lia is_master === true que nunca existia → a aba "Gestão de
        // usuários" nunca aparecia nem para o master.
        onEntrou(usuarioPlannerDeRecord(auth?.record, dados.email))
      } catch (erroPosLogin) {
        console.error('[login] erro LOCAL após login 200:', erroPosLogin)
        // A sessão está válida: entra com o e-mail digitado (o record pode ter
        // vindo em forma inesperada, mas o token está no authStore). Master sai
        // false (seguro) — o fallback não tem de onde ler permissões.
        onEntrou({ id: '', nome: '', email: dados.email })
      }
      return
    } catch (err) {
      // FALHA DE LOGIN REAL (a promessa do authWithPassword rejeitou): o
      // servidor recusou (4xx) ou a rede caiu. Nada do bloco de SUCESSO passa
      // por aqui — ver comentário v0.0.45 acima.
      // Mostra o erro REAL do servidor: a mensagem do campo (ex. domínio,
      // e-mail já cadastrado, senha curta) vai no próprio campo; as demais
      // (regra de coleção, servidor, conexão) vão no toast, nunca falham em silêncio.
      const errosDeCampo = extractFieldErrors(err)

      // ⚠ NENHUMA falha de cadastro abre a tela "Confirme seu e-mail": essa tela
      // diz "Enviamos um link" e só é verdade quando o CREATE retornou 200
      // (acima). Aqui, o create falhou (duplicado, domínio, senha curta…) — o
      // usuário PERMANECE no formulário com o erro no campo.
      //
      // E-mail JÁ CADASTRADO (PocketBase: unique no campo email → detalhe
      // "value must be unique"). Mensagem própria em português — o texto cru
      // em inglês parecia "validação quebrada" e confundiu o usuário. A conta
      // existente pode já estar verificada (ex.: criada pelo administrador),
      // então o caminho certo é a aba Entrar; se ela AINDA não confirmou o
      // e-mail, o botão "Reenviar e-mail de confirmação" (abaixo do erro)
      // dispara requestVerification — que funciona para conta existente
      // não verificada e não revela se o e-mail existe.
      if (ehCadastro && errosDeCampo.email && /unique/i.test(errosDeCampo.email)) {
        setErros({
          email:
            'Este e-mail já está cadastrado. Se for você, use a aba Entrar para acessar — se não lembra a senha, peça ao administrador.',
        })
        setTela({ tipo: 'reenvio_disponivel', email: dados.email })
        return
      }

      if (ehCadastro && errosDeCampo.email) {
        setErros({ email: errosDeCampo.email })
        return
      }

      // Login bloqueado porque a conta ainda não confirmou o e-mail
      // (onlyVerified=true): erro "Failed to authenticate." (400), o MESMO erro
      // de uma senha errada. O hook auth-com-verificacao (pb_hooks) devolve
      // "Account has not confirmed the e-mail." quando a conta existe e está
      // não verificada — só esse texto abre a tela "Confirme seu e-mail".
      // Sem esse texto (ex.: "Failed to authenticate." = senha errada), cai no
      // "E-mail ou senha incorretos." abaixo — JAMAIS no aviso de conexão,
      // pois o servidor RESPONDEU 400.
      // O texto identificável do hook ("Account has not confirmed the e-mail.")
      // vive na MENSAGEM BRUTA do erro (error.response.message). O
      // getErrorMessage() devolve a mensagem do CAMPO (em português, do
      // validationData) quando ela existe — testar contra ela quebrava a
      // detecção e mandava o usuário para "E-mail ou senha incorretos." em vez
      // da tela "Confirme seu e-mail". Também aceitamos o code do campo
      // (account_not_verified), que é estável entre versões.
      const mensagemBruta =
        err instanceof ClientResponseError ? String(err.response?.message ?? '') : ''
      const dadosBrutos: unknown =
        err instanceof ClientResponseError ? err.response?.data : undefined
      const codigoIdentity =
        dadosBrutos && typeof dadosBrutos === 'object' && 'identity' in dadosBrutos
          ? String((dadosBrutos as { identity?: { code?: unknown } }).identity?.code ?? '')
          : ''
      const naoConfirmada =
        !ehCadastro &&
        !errosDeCampo.email &&
        (/confirmed the e-mail/i.test(mensagemBruta) || codigoIdentity === 'account_not_verified')

      // Conta inexistente para este e-mail — diferente de senha errada. Acontece
      // quando a conta foi APAGADA no painel (foi o caso do diagnóstico da
      // v0.0.38: a conta do marlon foi excluída e nenhum login/entra). Mensagem
      // NEUTRA: o PocketBase não revela existência de conta por design; aqui o
      // usuário aprende que redefinir senha não vai funcionar, e o caminho certo
      // é criar a conta de novo (aba "Criar conta").
      const contaInexistente =
        !ehCadastro &&
        !errosDeCampo.email &&
        mensagemBruta.toLowerCase().includes('não encontramos uma conta para')

      // Conta BLOQUEADA pelo master (migração 0024): o hook auth-com-verificacao
      // recusa o login com 403 "Conta bloqueada. Fale com o administrador."
      // (code account_blocked). Mensagem clara, NUNCA "senha incorretos".
      const bloqueada =
        !ehCadastro && !errosDeCampo.email
          ? /bloqueada/i.test(mensagemBruta) || codigoIdentity === 'account_blocked'
          : false
      if (bloqueada) {
        toast.error('Conta bloqueada. Fale com o administrador.')
        return
      }

      if (naoConfirmada) {
        setTela({ tipo: 'confirmar', email: base.email })
        return
      }

      if (contaInexistente) {
        setErros({
          email:
            'Não encontramos uma conta para este e-mail. Se já teve acesso e não lembra, crie a conta novamente na aba "Criar conta".',
        })
        return
      }

      // Resposta HTTP com status (400/401/429/500…) = o SERVIDOR respondeu:
      // mensagem específica do caso, NUNCA o aviso de falha de conexão.
      // Aviso de conexão só para falha de rede de verdade (status 0 / fetch
      // rejeitado / timeout) — ver ehFalhaRede() em lib/pocketbase/errors.
      if (ehFalhaRede(err)) {
        toast.error(
          'Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.',
        )
        return
      }
      toast.error(
        ehCadastro
          ? getErrorMessage(err) || 'Não foi possível criar a conta. Tente novamente.'
          : 'E-mail ou senha incorretos.',
      )
    } finally {
      setEnviando(false)
    }
  }

  // Aviso de e-mail duplicado, DENTRO do formulário: não promete envio algum —
  // apenas explica que a conta já existe e oferece o reenvio da confirmação
  // (útil se a conta existente ainda não confirmou o e-mail).
  const avisoDuplicado =
    tela.tipo === 'reenvio_disponivel' ? (
      <div
        role="status"
        className="mb-4 rounded-lg border border-[#1860a8]/30 bg-[#1860a8]/[0.06] p-3 text-left"
      >
        <p className="text-[13px] leading-relaxed text-[#0d3563]">
          A conta <b className="break-all">{tela.email}</b> já existe — <b>não criamos outra</b>. Se
          for você, use a aba <b>Entrar</b> com a sua senha; se não lembra, peça ao administrador.
        </p>
        <p className="mt-1 text-[12.5px] text-[#4a6179]">
          A conta ainda não confirmou o e-mail? Reenviamos o link para você:
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-2 w-full font-bold"
          onClick={() => reenviarConfirmacao(tela.email)}
        >
          {reenviando && <Loader2 className="animate-spin" aria-hidden="true" />}
          {reenviando ? 'Reenviando…' : 'Reenviar e-mail de confirmação'}
        </Button>
      </div>
    ) : null

  if (tela.tipo === 'confirmar') {
    return (
      <div className="min-h-dvh bg-[#f4f8fc] lg:flex">
        <PainelVisual />
        <div className="flex flex-1 items-center justify-center px-4 py-8 lg:h-dvh lg:overflow-y-auto lg:px-10">
          <div className="w-full max-w-md">
            <div className="rounded-[13px] border border-[#d3dfeb] bg-white p-6 text-center shadow-[0_8px_30px_rgba(20,80,150,0.14)] sm:p-8">
              <div
                aria-hidden="true"
                className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full"
                style={{ background: 'rgba(24,96,168,0.10)' }}
              >
                <MailCheck className="h-7 w-7 text-[#1860a8]" />
              </div>
              <h1 className="text-[20px] font-extrabold tracking-tight text-[#0d3563]">
                Confirme seu e-mail
              </h1>
              <p className="mt-3 text-[13.5px] leading-relaxed text-[#4a6179]">
                Enviamos um link de confirmação para{' '}
                <b className="break-all text-[#0d3563]">{tela.email}</b>. Abra o e-mail e clique em{' '}
                <b>Confirmar e-mail</b> para ativar seu acesso — depois disso, volte aqui e faça
                login normalmente.
              </p>
              <p className="mt-2 text-[12.5px] text-[#6b7f94]">
                Não recebeu? Confira também a caixa de spam.
              </p>

              <div className="mt-6 space-y-3">
                <Button
                  type="button"
                  aria-disabled={reenviando}
                  onClick={() => reenviarConfirmacao(tela.email)}
                  className="w-full font-bold text-white"
                  style={{
                    background: 'linear-gradient(135deg, #0d3563 0%, #1860a8 62%, #14508c 100%)',
                  }}
                >
                  {reenviando && <Loader2 className="animate-spin" aria-hidden="true" />}
                  {reenviando ? 'Reenviando…' : 'Reenviar e-mail de confirmação'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setCampos((c) => ({ ...c, email: tela.email, senha: '' }))
                    setTela({ tipo: 'formulario' })
                  }}
                  className="w-full font-bold"
                >
                  Voltar para o login
                </Button>
              </div>
            </div>

            <p className="mt-4 text-center text-[11px] text-[#6b7f94]">
              Acesso exclusivo para colaboradores da Construtora Planner Engenharia.
            </p>
          </div>
        </div>
      </div>
    )
  }

  const alternancia = (
    <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-[#eef2f8] p-1">
      {(['entrar', 'cadastrar'] as const).map((m) => (
        <button
          key={m}
          type="button"
          onClick={() => trocarModo(m)}
          aria-pressed={modo === m}
          className={cn(
            'rounded-md px-3 py-2 text-[12.5px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1860a8]',
            modo === m ? 'bg-white text-[#0d3563] shadow-sm' : 'text-[#4a6179] hover:bg-white/60',
          )}
        >
          {m === 'entrar' ? 'Entrar' : 'Criar conta'}
        </button>
      ))}
    </div>
  )

  const formulario = (
    <form noValidate onSubmit={aoEnviar} className="space-y-4">
      {modo === 'cadastrar' && (
        <div className="space-y-2">
          <Label htmlFor={idNome}>Nome completo</Label>
          <Input
            id={idNome}
            name="nome"
            autoComplete="name"
            enterKeyHint="next"
            required
            value={campos.nome}
            onChange={(e) => definir('nome', e.target.value)}
            aria-invalid={!!erros.nome}
          />
          {erros.nome && <p className="text-sm font-medium text-destructive">{erros.nome}</p>}
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor={idEmail}>E-mail</Label>
        {modo === 'cadastrar' && (
          <p id={`${idEmail}-descricao`} className="text-sm text-muted-foreground">
            Somente e-mails <b>@{DOMINIO}</b> são aceitos.
          </p>
        )}
        <Input
          id={idEmail}
          name="email"
          type="email"
          autoComplete="username"
          spellCheck={false}
          enterKeyHint="next"
          aria-describedby={modo === 'cadastrar' ? `${idEmail}-descricao` : undefined}
          placeholder="nome@construtoraplanner.com.br"
          value={campos.email}
          onChange={(e) => definir('email', e.target.value)}
          aria-invalid={!!erros.email}
        />
        {erros.email && <p className="text-sm font-medium text-destructive">{erros.email}</p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor={idSenha}>Senha</Label>
        {modo === 'cadastrar' && (
          <p id={`${idSenha}-descricao`} className="text-sm text-muted-foreground">
            Mínimo de 8 caracteres.
          </p>
        )}
        <div className="relative">
          <Input
            id={idSenha}
            name="senha"
            type={verSenha ? 'text' : 'password'}
            autoComplete={modo === 'cadastrar' ? 'new-password' : 'current-password'}
            enterKeyHint="go"
            required
            aria-describedby={modo === 'cadastrar' ? `${idSenha}-descricao` : undefined}
            className="pr-10"
            value={campos.senha}
            onChange={(e) => definir('senha', e.target.value)}
            aria-invalid={!!erros.senha}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute right-0 top-0"
            aria-label={verSenha ? 'Ocultar senha' : 'Mostrar senha'}
            aria-pressed={verSenha}
            onClick={() => setVerSenha((v) => !v)}
          >
            {verSenha ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
          </Button>
        </div>
        {erros.senha && <p className="text-sm font-medium text-destructive">{erros.senha}</p>}
        {modo === 'entrar' && (
          <div className="flex justify-end">
            <BotaoEsqueciSenha email={campos.email} />
          </div>
        )}
      </div>

      <Button
        type="submit"
        aria-disabled={enviando}
        className="w-full font-bold text-white"
        style={{ background: 'linear-gradient(135deg, #0d3563 0%, #1860a8 62%, #14508c 100%)' }}
      >
        {enviando && <Loader2 className="animate-spin" aria-hidden="true" />}
        {enviando
          ? modo === 'cadastrar'
            ? 'Criando conta…'
            : 'Entrando…'
          : modo === 'cadastrar'
            ? 'Criar conta'
            : 'Entrar'}
      </Button>
    </form>
  )

  return (
    <div className="min-h-dvh bg-[#f4f8fc] lg:flex">
      <PainelVisual />

      {/* ── Formulário (direita; centralizado verticalmente em telas largas) ── */}
      <div className="flex flex-1 items-center justify-center px-4 py-8 lg:h-dvh lg:overflow-y-auto lg:px-10">
        <div className="w-full max-w-md">
          {/* No mobile: logo em cima do card, dentro de uma área clara */}
          <div className="mb-5 flex justify-center lg:hidden">
            <div className="rounded-xl border border-[#d3dfeb] bg-white p-3 shadow-[0_1px_4px_rgba(20,80,150,0.12)]">
              <img
                src={logoPlanner}
                alt="Planner Construtora — Engenharia"
                className="h-10 w-auto"
                width={512}
                height={170}
              />
            </div>
          </div>

          <div className="rounded-[13px] border border-[#d3dfeb] bg-white p-6 shadow-[0_8px_30px_rgba(20,80,150,0.14)] sm:p-8">
            {alternancia}
            {avisoDuplicado}
            {formulario}
          </div>

          <p className="mt-4 text-center text-[11px] text-[#6b7f94]">
            Acesso exclusivo para colaboradores da Construtora Planner Engenharia.
          </p>
        </div>
      </div>
    </div>
  )
}

/** Painel visual da esquerda (banner + logo + texto institucional), compartilhado pelas telas de login e de confirmação. */
export function PainelVisual() {
  return (
    <div
      className="relative flex w-full flex-col justify-between overflow-hidden bg-[#0d3563] lg:h-dvh lg:w-[46%] lg:shrink-0"
      style={{ minHeight: '10rem' }}
    >
      <img
        src={bannerPlanner}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 h-full w-full object-cover"
        width={1747}
        height={910}
      />
      {/* Véu azul-escuro para legibilidade do texto sobre o banner */}
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(115deg, rgba(13,53,99,0.92) 0%, rgba(13,53,99,0.66) 38%, rgba(13,53,99,0.18) 72%, rgba(13,53,99,0.42) 100%)',
        }}
      />

      {/* Logo em card branco (o logo tem fundo branco — não pode sumir no banner) */}
      <div className="relative z-10 p-6 lg:p-10">
        <div className="inline-block rounded-xl bg-white p-3 shadow-lg shadow-[#0d3563]/30">
          <img
            src={logoPlanner}
            alt="Planner Construtora — Engenharia"
            className="h-11 w-auto lg:h-14"
            width={512}
            height={170}
          />
        </div>
      </div>

      {/* Texto institucional sobre o banner */}
      <div className="relative z-10 p-6 text-white lg:p-10">
        <div
          className="mb-3 inline-block rounded-[20px] px-3 py-1 text-[10.5px] font-bold uppercase tracking-wider"
          style={{
            background: 'rgba(255,255,255,0.16)',
            border: '1px solid rgba(255,255,255,0.25)',
          }}
        >
          Construtora Planner Engenharia
        </div>
        <h1 className="text-[26px] font-extrabold leading-tight tracking-tight lg:text-[32px]">
          Simulador de Lances
        </h1>
        <p className="mt-2 max-w-sm text-[13px] leading-relaxed opacity-95">
          Acesso restrito — entre com seu e-mail da Planner para simular lances, prazos e composição
          de preço.
        </p>
      </div>
    </div>
  )
}
