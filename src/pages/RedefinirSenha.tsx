import { useId, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ClientResponseError } from 'pocketbase'
import { z } from 'zod'
import { CheckCircle2, Loader2, XCircle } from 'lucide-react'

import pb from '@/lib/pocketbase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PainelVisual } from './TelaLogin'

type Estado = 'formulario' | 'salvando' | 'sucesso' | 'erro'
type Erros = Partial<Record<'senha' | 'confirmacao', string>>

/**
 * Aviso de falha do submit, SEMPRE visível em vermelho (role="alert") dentro do
 * card: nada pode morrer em silêncio — nem validação, nem erro do servidor, nem
 * falha de rede (relato da v0.0.93: o formulário "não fazia nada" e NENHUMA
 * chamada confirm-password-reset chegava ao servidor).
 */
function avisoErro(texto: string) {
  return (
    <p
      role="alert"
      className="rounded-md border border-[#be1e2d]/30 bg-[#be1e2d]/[0.06] px-3 py-2 text-[13px] font-medium text-[#be1e2d]"
    >
      {texto}
    </p>
  )
}

/**
 * Distingue, no erro do confirm-password-reset, o que o USUÁRIO pode corrigir
 * na própria tela (senha curta, senhas diferentes — o servidor responde 400
 * com detalhes por campo) de um link inválido/expirado/usado. Sem isso, uma
 * senha de 7 caracteres exibia "link inválido" e o usuário pedia um novo
 * e-mail para sempre — nunca concluindo a redefinição.
 */
function errosDoServidor(error: unknown): Erros | null {
  if (!(error instanceof ClientResponseError) || error.status === 0) return null
  const data = error.response?.data
  const novos: Erros = {}
  if (data && typeof data === 'object') {
    for (const campo of ['password', 'passwordConfirm'] as const) {
      const detalhe = (data as Record<string, { message?: unknown }>)[campo]
      if (detalhe && typeof detalhe.message === 'string') {
        novos[campo === 'password' ? 'senha' : 'confirmacao'] = detalhe.message
      }
    }
  }
  // Com mensagem de campo aproveitável, devolve para exibir no próprio campo;
  // sem nenhuma (token expirado/usado, resposta genérica), é "link ruim".
  return Object.keys(novos).length > 0 ? novos : null
}

// Mesmo critério da troca da própria senha ("Minha senha", v0.0.89): mínimo de
// 8 caracteres, com letras e números.
const schema = z
  .object({
    senha: z
      .string()
      .min(8, 'A senha deve ter no mínimo 8 caracteres')
      .regex(/[A-Za-z]/, 'A senha deve conter pelo menos uma letra')
      .regex(/[0-9]/, 'A senha deve conter pelo menos um número'),
    confirmacao: z.string().min(1, 'Repita a nova senha'),
  })
  .refine((d) => d.senha === d.confirmacao, {
    message: 'As senhas não conferem',
    path: ['confirmacao'],
  })

/**
 * Tela de nova senha, na rota /reset-password?token=...
 * O link do e-mail de redefinição do PocketBase cai aqui: lê o token da URL e
 * grava a nova senha (confirmPasswordReset). Sem token, mostra o erro direto.
 */
export default function RedefinirSenha() {
  const navigate = useNavigate()
  // Token do link: o template do e-mail (migration 0027) monta
  // /reset-password?token={TOKEN}. trim() defende contra espaços/quebra de
  // linha que clientes de e-mail costumam anexar ao link no final.
  const [token] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    return (params.get('token') ?? '').trim()
  })
  const [estado, setEstado] = useState<Estado>(() => (token ? 'formulario' : 'erro'))
  const [erroGeral, setErroGeral] = useState('')
  const [senha, setSenha] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [erros, setErros] = useState<Erros>({})

  const idSenha = useId()
  const idConfirmacao = useId()

  async function aoEnviar(ev: React.FormEvent) {
    ev.preventDefault()
    if (estado === 'salvando') return
    setErroGeral('')
    const parsed = schema.safeParse({ senha, confirmacao })
    if (!parsed.success) {
      const novos: Erros = {}
      for (const item of parsed.error.issues) {
        const campo = item.path[0] as keyof Erros | undefined
        if (campo && !novos[campo]) novos[campo] = item.message
      }
      setErros(novos)
      setErroGeral('Confira os campos destacados abaixo e tente novamente.')
      return
    }
    setErros({})
    setEstado('salvando')
    try {
      await pb.collection('users').confirmPasswordReset(token, senha, confirmacao)
      setSenha('')
      setConfirmacao('')
      setEstado('sucesso')
    } catch (error) {
      // Erro que o USUÁRIO pode corrigir na tela (senha curta, senhas
      // diferentes): mostra no campo e deixa o formulário aberto — o link
      // continua válido, só a tentativa falhou.
      const deCampo = errosDoServidor(error)
      if (deCampo) {
        setErros(deCampo)
        setErroGeral('Confira os campos destacados abaixo e tente novamente.')
        setEstado('formulario')
        return
      }
      // Falha de REDE (status 0: o servidor nem respondeu) tem aviso próprio e
      // deixa o formulário aberto para tentar de novo — nunca falha silenciosa.
      if (error instanceof ClientResponseError && error.status === 0) {
        setErroGeral(
          'Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.',
        )
        setEstado('formulario')
        return
      }
      // Token inválido, expirado ou já usado (o PocketBase responde 400 sem
      // detalhe de campo): estado "erro" com aviso vermelho visível.
      setEstado('erro')
    }
  }

  return (
    <div className="min-h-dvh bg-[#f4f8fc] lg:flex">
      <PainelVisual />

      <div className="flex flex-1 items-center justify-center px-4 py-8 lg:h-dvh lg:overflow-y-auto lg:px-10">
        <div className="w-full max-w-md">
          <div className="rounded-[13px] border border-[#d3dfeb] bg-white p-6 text-center shadow-[0_8px_30px_rgba(20,80,150,0.14)] sm:p-8">
            {(estado === 'formulario' || estado === 'salvando') && (
              <form noValidate onSubmit={aoEnviar} className="space-y-4 text-left">
                <div className="text-center">
                  {erroGeral && <div className="mb-4 text-left">{avisoErro(erroGeral)}</div>}
                  <h1 className="text-[20px] font-extrabold tracking-tight text-[#0d3563]">
                    Definir nova senha
                  </h1>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-[#4a6179]">
                    Escolha uma nova senha para entrar no Simulador de Lances.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor={idSenha}>Nova senha</Label>
                  <p id={`${idSenha}-descricao`} className="text-sm text-muted-foreground">
                    Mínimo de 8 caracteres, com letras e números.
                  </p>
                  <Input
                    id={idSenha}
                    name="senha"
                    type="password"
                    autoComplete="new-password"
                    required
                    aria-describedby={`${idSenha}-descricao`}
                    aria-invalid={!!erros.senha}
                    value={senha}
                    onChange={(e) => setSenha(e.target.value)}
                  />
                  {erros.senha && (
                    <p className="text-sm font-medium text-destructive">{erros.senha}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor={idConfirmacao}>Repita a nova senha</Label>
                  <Input
                    id={idConfirmacao}
                    name="confirmacao"
                    type="password"
                    autoComplete="new-password"
                    required
                    aria-invalid={!!erros.confirmacao}
                    value={confirmacao}
                    onChange={(e) => setConfirmacao(e.target.value)}
                  />
                  {erros.confirmacao && (
                    <p className="text-sm font-medium text-destructive">{erros.confirmacao}</p>
                  )}
                </div>

                <Button
                  type="submit"
                  aria-disabled={estado === 'salvando'}
                  className="w-full font-bold text-white"
                  style={{
                    background: 'linear-gradient(135deg, #0d3563 0%, #1860a8 62%, #14508c 100%)',
                  }}
                >
                  {estado === 'salvando' && <Loader2 className="animate-spin" aria-hidden="true" />}
                  {estado === 'salvando' ? 'Salvando…' : 'Salvar nova senha'}
                </Button>
              </form>
            )}

            {estado === 'sucesso' && (
              <div role="status" aria-live="polite">
                <div
                  aria-hidden="true"
                  className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full"
                  style={{ background: 'rgba(24,96,168,0.10)' }}
                >
                  <CheckCircle2 className="h-7 w-7 text-[#1860a8]" />
                </div>
                <h1 className="text-[20px] font-extrabold tracking-tight text-[#0d3563]">
                  ✓ Senha redefinida com sucesso.
                </h1>
                <p className="mt-3 text-[13.5px] leading-relaxed text-[#4a6179]">
                  Sua nova senha já está valendo. Volte ao login e entre com ela.
                </p>
                <div className="mt-6">
                  <Button
                    type="button"
                    onClick={() => navigate('/')}
                    className="w-full font-bold text-white"
                    style={{
                      background: 'linear-gradient(135deg, #0d3563 0%, #1860a8 62%, #14508c 100%)',
                    }}
                  >
                    Ir para o login
                  </Button>
                </div>
              </div>
            )}

            {estado === 'erro' && (
              <div role="status" aria-live="polite">
                <div
                  aria-hidden="true"
                  className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full"
                  style={{ background: 'rgba(190,30,45,0.08)' }}
                >
                  <XCircle className="h-7 w-7 text-[#be1e2d]" />
                </div>
                <h1 className="text-[20px] font-extrabold tracking-tight text-[#0d3563]">
                  Não foi possível redefinir a senha
                </h1>
                {avisoErro('Este link de redefinição é inválido, expirou ou já foi usado.')}
                <p className="mt-3 text-[13.5px] leading-relaxed text-[#4a6179]">
                  Volte ao login e use “Esqueci minha senha” para receber um novo link.
                </p>
                <div className="mt-6">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => navigate('/')}
                    className="w-full font-bold"
                  >
                    Voltar ao login
                  </Button>
                </div>
              </div>
            )}
          </div>

          <p className="mt-4 text-center text-[11px] text-[#6b7f94]">
            Acesso exclusivo para colaboradores da Construtora Planner Engenharia.
          </p>
        </div>
      </div>
    </div>
  )
}
