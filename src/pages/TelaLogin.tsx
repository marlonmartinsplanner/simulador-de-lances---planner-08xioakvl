import { useId, useState } from 'react'
import { toast } from 'sonner'
import { ClientResponseError } from 'pocketbase'
import { z } from 'zod'
import { Eye, EyeOff, Loader2 } from 'lucide-react'

import pb from '@/lib/pocketbase/client'
// Imagens institucionais (as MESMAS usadas no topo do simulador em Simulador.tsx).
import bannerPlanner from '@/assets/fundodiagramadaplanner-9461b.png'
import logoPlanner from '@/assets/construtora-planner-engenharia-2c11f.png'
import { extractFieldErrors, getErrorMessage } from '@/lib/pocketbase/errors'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

const DOMINIO = 'construtoraplanner.com.br'

export interface UsuarioPlanner {
  id: string
  nome: string
  email: string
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
 * Tela de login/cadastro exibida antes do simulador. Estilo institucional Planner:
 * split-screen — painel visual com o banner institucional de um lado e o
 * formulário em card branco do outro; no celular empilha (logo, banner fino,
 * formulário).
 *
 * Os campos são CONTROLADOS (value/onChange no state do React), sem biblioteca de
 * formulário entre o teclado e o valor: cada tecla digitada passa direto para o
 * campo — não há nada que possa prender foco, bloquear digitação ou resetar o
 * valor enquanto o usuário escreve. A validação (zod) roda só no envio.
 */
export default function TelaLogin({ onEntrou }: { onEntrou: (u: UsuarioPlanner) => void }) {
  const [modo, setModo] = useState<'entrar' | 'cadastrar'>('entrar')
  const [verSenha, setVerSenha] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [campos, setCampos] = useState<Campos>(CAMPOS_VAZIOS)
  const [erros, setErros] = useState<Erros>({})

  const idNome = useId()
  const idEmail = useId()
  const idSenha = useId()

  function trocarModo(m: 'entrar' | 'cadastrar') {
    setModo(m)
    setErros({})
    setVerSenha(false)
  }

  function definir(campo: keyof Campos, valor: string) {
    setCampos((c) => ({ ...c, [campo]: valor }))
    // Apaga o erro do campo assim que o usuário começa a corrigi-lo.
    setErros((e) => (e[campo] ? { ...e, [campo]: undefined } : e))
  }

  async function aoEnviar(ev: React.FormEvent) {
    ev.preventDefault()
    if (enviando) return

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
      }
      const auth = await pb.collection('users').authWithPassword(dados.email, base.senha)
      const r = auth.record
      onEntrou({
        id: r.id,
        nome: String(r.get('name') || r.email.split('@')[0]),
        email: r.email,
      })
    } catch (err) {
      // Mostra o erro REAL do servidor: a mensagem do campo (ex. domínio,
      // e-mail já cadastrado, senha curta) vai no próprio campo; as demais
      // (regra de coleção, servidor, conexão) vão no toast, nunca falham em silêncio.
      const errosDeCampo = extractFieldErrors(err)
      if (errosDeCampo.email) {
        setErros({ email: errosDeCampo.email })
        return
      }
      const semResposta = err instanceof ClientResponseError && err.status === 0
      toast.error(
        semResposta
          ? 'Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.'
          : ehCadastro
            ? getErrorMessage(err) || 'Não foi possível criar a conta. Tente novamente.'
            : 'E-mail ou senha incorretos.',
      )
    } finally {
      setEnviando(false)
    }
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
      {/* ── Painel visual (esquerda em telas largas; banner fino no mobile) ── */}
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
            Acesso restrito — entre com seu e-mail da Planner para simular lances, prazos e
            composição de preço.
          </p>
        </div>
      </div>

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
