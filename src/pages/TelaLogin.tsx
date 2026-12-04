import { useId, useState } from 'react'
import { toast } from 'sonner'
import { ClientResponseError } from 'pocketbase'
import { z } from 'zod'
import { Eye, EyeOff, Loader2 } from 'lucide-react'

import pb from '@/lib/pocketbase/client'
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
 * Tela de login/cadastro exibida antes do simulador. Estilo institucional Planner.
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

  return (
    <div
      className="flex min-h-dvh flex-col items-center justify-center p-4"
      style={{
        background:
          'radial-gradient(circle at 1px 1px, #cdd9e8 1px, transparent 0) 0 0/16px 16px, linear-gradient(160deg, #f4f8fc, #e9f1f9)',
      }}
    >
      <div className="w-full max-w-md">
        <div
          className="rounded-t-[13px] px-6 py-5 text-white"
          style={{ background: 'linear-gradient(135deg, #0d3563 0%, #1860a8 62%, #14508c 100%)' }}
        >
          <div
            className="mb-2 inline-block rounded-[20px] px-3 py-1 text-[10.5px] font-bold uppercase tracking-wider"
            style={{
              background: 'rgba(255,255,255,0.16)',
              border: '1px solid rgba(255,255,255,0.25)',
            }}
          >
            Construtora Planner Engenharia
          </div>
          <h1 className="text-[21px] font-extrabold tracking-tight">Simulador de Lances</h1>
          <p className="mt-1 text-[12.5px] opacity-90">
            Acesso restrito — entre com seu e-mail da Planner.
          </p>
        </div>

        <div className="rounded-b-[13px] border border-t-0 border-[#d3dfeb] bg-white p-6 shadow-[0_1px_4px_rgba(20,80,150,0.08)]">
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-[#eef2f8] p-1">
            {(['entrar', 'cadastrar'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => trocarModo(m)}
                aria-pressed={modo === m}
                className={cn(
                  'rounded-md px-3 py-2 text-[12.5px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1860a8]',
                  modo === m
                    ? 'bg-white text-[#0d3563] shadow-sm'
                    : 'text-[#4a6179] hover:bg-white/60',
                )}
              >
                {m === 'entrar' ? 'Entrar' : 'Criar conta'}
              </button>
            ))}
          </div>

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

            <Button type="submit" aria-disabled={enviando} className="w-full font-bold">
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
        </div>

        <p className="mt-4 text-center text-[11px] text-[#6b7f94]">
          Acesso exclusivo para colaboradores da Construtora Planner Engenharia.
        </p>
      </div>
    </div>
  )
}
