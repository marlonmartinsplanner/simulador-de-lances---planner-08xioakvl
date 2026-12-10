import { useEffect, useId, useState } from 'react'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'

import pb from '@/lib/pocketbase/client'
import { ehFalhaRede } from '@/lib/pocketbase/errors'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

/**
 * Link "Esqueci minha senha?" da tela de login (aba Entrar). Abre um diálogo
 * com o campo de e-mail pré-preenchido com o que estiver no formulário e envia
 * o pedido de redefinição ao PocketBase (requestPasswordReset).
 *
 * Mensagem de sucesso GENÉRICA de propósito: o PocketBase não revela se o
 * e-mail existe, e a UI também não deve (padrão de segurança — evita
 * enumeração de contas). O aviso de CONEXÃO só para falha de rede de verdade
 * (ehFalhaRede, status 0 / fetch rejeitado); resposta HTTP com status é
 * mensagem neutra de envio.
 */
export function BotaoEsqueciSenha({ email }: { email: string }) {
  const [aberto, setAberto] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [valor, setValor] = useState(email)

  // Sincroniza o e-mail digitado no formulário enquanto o diálogo está fechado.
  useEffect(() => {
    if (!aberto) setValor(email)
  }, [aberto, email])

  const idEmail = useId()

  function abrir() {
    setValor(email)
    setAberto(true)
  }

  function fechar(abertoNovo: boolean) {
    if (!enviando) setAberto(abertoNovo)
  }

  async function enviar(ev: React.FormEvent) {
    ev.preventDefault()
    if (enviando) return
    const alvo = valor.trim()
    if (!/^\S+@\S+\.\S+$/.test(alvo)) {
      toast.error('Informe um e-mail válido no formato nome@exemplo.com.')
      return
    }
    setEnviando(true)
    try {
      await pb.collection('users').requestPasswordReset(alvo)
      toast.success(
        `Se este e-mail estiver cadastrado, enviamos um link de redefinição. Confira também o spam.`,
      )
      setAberto(false)
    } catch (err) {
      // Resposta HTTP com status = o SERVIDOR respondeu (a resposta do
      // request-password-reset é igual para e-mail existente ou não, por
      // design do PocketBase). O aviso de CONEXÃO só aparece em falha de rede
      // de verdade — ver ehFalhaRede() em lib/pocketbase/errors.
      toast.error(
        ehFalhaRede(err)
          ? 'Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.'
          : 'Não foi possível enviar o link agora. Tente novamente em instantes.',
      )
    } finally {
      setEnviando(false)
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="link"
        className="h-auto p-0 text-[12.5px] font-bold text-[#1860a8]"
        onClick={abrir}
      >
        Esqueci minha senha?
      </Button>

      <Dialog open={aberto} onOpenChange={fechar}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Recuperar senha</DialogTitle>
            <DialogDescription>
              Informe seu e-mail e enviaremos um link para você criar uma nova senha.
            </DialogDescription>
          </DialogHeader>

          <form noValidate onSubmit={enviar} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor={idEmail}>E-mail</Label>
              <Input
                id={idEmail}
                name="email"
                type="email"
                autoComplete="username"
                spellCheck={false}
                enterKeyHint="send"
                required
                placeholder="nome@construtoraplanner.com.br"
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                autoFocus
              />
            </div>
            <DialogFooter className="gap-2 sm:gap-2">
              <Button type="button" variant="outline" onClick={() => setAberto(false)}>
                Cancelar
              </Button>
              <Button
                type="submit"
                aria-disabled={enviando}
                className="font-bold text-white"
                style={{
                  background: 'linear-gradient(135deg, #0d3563 0%, #1860a8 62%, #14508c 100%)',
                }}
              >
                {enviando && <Loader2 className="animate-spin" aria-hidden="true" />}
                {enviando ? 'Enviando…' : 'Enviar link'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
