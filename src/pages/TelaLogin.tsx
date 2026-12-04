import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { ClientResponseError } from 'pocketbase'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Eye, EyeOff, Loader2 } from 'lucide-react'

import pb from '@/lib/pocketbase/client'
import { extractFieldErrors, getErrorMessage } from '@/lib/pocketbase/errors'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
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

const schemaCadastro = z.object({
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

type FormEntrar = z.infer<typeof schemaEntrar>
type FormCadastro = z.infer<typeof schemaCadastro>

/** Tela de login/cadastro exibida antes do simulador. Estilo institucional Planner. */
export default function TelaLogin({ onEntrou }: { onEntrou: (u: UsuarioPlanner) => void }) {
  const [modo, setModo] = useState<'entrar' | 'cadastrar'>('entrar')
  const [verSenha, setVerSenha] = useState(false)

  const entrar = useForm<FormEntrar>({
    resolver: zodResolver(schemaEntrar),
    mode: 'onTouched',
    defaultValues: { email: '', senha: '' },
  })

  const cadastrar = useForm<FormCadastro>({
    resolver: zodResolver(schemaCadastro),
    mode: 'onTouched',
    defaultValues: { nome: '', email: '', senha: '' },
  })

  useEffect(() => {
    if (modo === 'entrar') cadastrar.reset()
    else entrar.reset()
  }, [modo]) // eslint-disable-line react-hooks/exhaustive-deps

  async function aoEntrar(v: FormEntrar) {
    try {
      const auth = await pb.collection('users').authWithPassword(v.email, v.senha)
      const u = auth.record
      onEntrou({ id: u.id, nome: String(u.get('name') || u.email.split('@')[0]), email: u.email })
    } catch (err) {
      // Sem erro de rede (sem resposta do servidor), avisa que o acesso falhou
      // por conexão — não é "senha incorreta".
      const semResposta = err instanceof ClientResponseError && err.status === 0
      toast.error(
        semResposta
          ? 'Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.'
          : 'E-mail ou senha incorretos.',
      )
    }
  }

  async function aoCadastrar(v: FormCadastro) {
    if (!eEmailPlanner(v.email)) {
      cadastrar.setError('email', {
        message: `Somente e-mails com o domínio @${DOMINIO} podem se cadastrar.`,
      })
      return
    }
    try {
      const u = await pb.collection('users').create({
        name: v.nome,
        email: v.email,
        password: v.senha,
        passwordConfirm: v.senha,
      })
      const auth = await pb.collection('users').authWithPassword(v.email, v.senha)
      void u
      const r = auth.record
      onEntrou({ id: r.id, nome: String(r.get('name') || r.email.split('@')[0]), email: r.email })
    } catch (err) {
      // Mostra o erro REAL do servidor: a mensagem do campo (ex. domínio,
      // e-mail já cadastrado, senha curta) vai no próprio campo; as demais
      // (regra de coleção, servidor) vão no toast, nunca falham em silêncio.
      const errosDeCampo = extractFieldErrors(err)
      if (errosDeCampo.email) {
        cadastrar.setError('email', { message: errosDeCampo.email }, { shouldFocus: true })
        return
      }
      toast.error(getErrorMessage(err) || 'Não foi possível criar a conta. Tente novamente.')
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
                onClick={() => setModo(m)}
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

          {modo === 'entrar' ? (
            <Form {...entrar}>
              <form noValidate onSubmit={entrar.handleSubmit(aoEntrar)} className="space-y-4">
                <FormField
                  control={entrar.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>E-mail</FormLabel>
                      <FormControl>
                        <Input
                          type="email"
                          autoComplete="username"
                          spellCheck={false}
                          enterKeyHint="next"
                          placeholder="nome@construtoraplanner.com.br"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={entrar.control}
                  name="senha"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Senha</FormLabel>
                      <div className="relative">
                        <FormControl>
                          <Input
                            type={verSenha ? 'text' : 'password'}
                            autoComplete="current-password"
                            enterKeyHint="go"
                            required
                            className="pr-10"
                            {...field}
                          />
                        </FormControl>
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
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <BotaoEnviar
                  enviando={entrar.formState.isSubmitting}
                  rotuloParado="Entrar"
                  rotuloEnviando="Entrando…"
                />
              </form>
            </Form>
          ) : (
            <Form {...cadastrar}>
              <form noValidate onSubmit={cadastrar.handleSubmit(aoCadastrar)} className="space-y-4">
                <FormField
                  control={cadastrar.control}
                  name="nome"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Nome completo</FormLabel>
                      <FormControl>
                        <Input autoComplete="name" enterKeyHint="next" required {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={cadastrar.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>E-mail</FormLabel>
                      <FormDescription>
                        Somente e-mails <b>@{DOMINIO}</b> são aceitos.
                      </FormDescription>
                      <FormControl>
                        <Input
                          type="email"
                          autoComplete="username"
                          spellCheck={false}
                          enterKeyHint="next"
                          placeholder="nome@construtoraplanner.com.br"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={cadastrar.control}
                  name="senha"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Senha</FormLabel>
                      <FormDescription>Mínimo de 8 caracteres.</FormDescription>
                      <div className="relative">
                        <FormControl>
                          <Input
                            type={verSenha ? 'text' : 'password'}
                            autoComplete="new-password"
                            enterKeyHint="go"
                            required
                            className="pr-10"
                            {...field}
                          />
                        </FormControl>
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
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <BotaoEnviar
                  enviando={cadastrar.formState.isSubmitting}
                  rotuloParado="Criar conta"
                  rotuloEnviando="Criando conta…"
                />
              </form>
            </Form>
          )}
        </div>

        <p className="mt-4 text-center text-[11px] text-[#6b7f94]">
          Acesso exclusivo para colaboradores da Construtora Planner Engenharia.
        </p>
      </div>
    </div>
  )
}

function BotaoEnviar({
  enviando,
  rotuloParado,
  rotuloEnviando,
}: {
  enviando: boolean
  rotuloParado: string
  rotuloEnviando: string
}) {
  return (
    <Button type="submit" aria-disabled={enviando} className="w-full font-bold">
      {enviando && <Loader2 className="animate-spin" aria-hidden="true" />}
      {enviando ? rotuloEnviando : rotuloParado}
    </Button>
  )
}
