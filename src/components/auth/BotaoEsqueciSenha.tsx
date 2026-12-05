import { useState } from 'react'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'

import pb from '@/lib/pocketbase/client'
import { ehFalhaRede } from '@/lib/pocketbase/errors'
import { Button } from '@/components/ui/button'

/**
 * Link "Esqueci minha senha" da tela de login. Pede ao PocketBase o e-mail de
 * redefinição (requestPasswordReset) para o e-mail digitado no campo acima.
 * O PocketBase não revela se o e-mail existe, então a mensagem é a mesma.
 */
export function BotaoEsqueciSenha({ email }: { email: string }) {
  const [enviando, setEnviando] = useState(false)

  async function enviar() {
    if (enviando) return
    const alvo = email.trim()
    if (!/^\S+@\S+\.\S+$/.test(alvo)) {
      toast.error('Digite seu e-mail no campo acima para receber o link de redefinição.')
      return
    }
    setEnviando(true)
    try {
      await pb.collection('users').requestPasswordReset(alvo)
      toast.success(
        `Se o e-mail ${alvo} estiver cadastrado, enviamos um link para redefinir a senha. Confira também o spam.`,
      )
    } catch (err) {
      // Resposta HTTP com status = o SERVIDOR respondeu (a mensagem é a mesma
      // para e-mail existente ou não, por design do PocketBase). O aviso de
      // CONEXÃO só aparece em falha de rede de verdade — ver ehFalhaRede().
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
    <Button
      type="button"
      variant="link"
      aria-disabled={enviando}
      onClick={enviar}
      className="h-auto p-0 text-[12.5px] font-bold text-[#1860a8]"
    >
      {enviando && <Loader2 className="animate-spin" aria-hidden="true" />}
      {enviando ? 'Enviando…' : 'Esqueci minha senha'}
    </Button>
  )
}
