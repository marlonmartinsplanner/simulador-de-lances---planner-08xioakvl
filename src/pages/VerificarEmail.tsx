import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, Loader2, XCircle } from 'lucide-react'

import pb from '@/lib/pocketbase/client'
import { Button } from '@/components/ui/button'
import { PainelVisual } from './TelaLogin'

type Estado = 'verificando' | 'sucesso' | 'erro'

/**
 * Tela interna de confirmação de e-mail, na rota /verify-email?token=...
 * O link do e-mail de confirmação do PocketBase cai aqui: lê o token da URL e
 * confirma a conta na coleção "users" (confirm-verification).
 */
export default function VerificarEmail() {
  const navigate = useNavigate()
  const [estado, setEstado] = useState<Estado>('verificando')
  // Guarda contra a dupla execução do useEffect (StrictMode): o token só pode
  // ser usado uma vez; uma segunda chamada falharia e mostraria erro falso.
  const iniciou = useRef(false)

  useEffect(() => {
    if (iniciou.current) return
    iniciou.current = true

    const token = new URLSearchParams(window.location.search).get('token') ?? ''
    if (!token) {
      setEstado('erro')
      return
    }

    pb.collection('users')
      .confirmVerification(token)
      .then(() => setEstado('sucesso'))
      .catch(() => setEstado('erro'))
  }, [])

  const irParaLogin = () => navigate('/')

  return (
    <div className="min-h-dvh bg-[#f4f8fc] lg:flex">
      <PainelVisual />

      <div className="flex flex-1 items-center justify-center px-4 py-8 lg:h-dvh lg:overflow-y-auto lg:px-10">
        <div className="w-full max-w-md">
          <div
            role="status"
            aria-live="polite"
            className="rounded-[13px] border border-[#d3dfeb] bg-white p-6 text-center shadow-[0_8px_30px_rgba(20,80,150,0.14)] sm:p-8"
          >
            {estado === 'verificando' && (
              <>
                <div
                  aria-hidden="true"
                  className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full"
                  style={{ background: 'rgba(24,96,168,0.10)' }}
                >
                  <Loader2 className="h-7 w-7 animate-spin text-[#1860a8]" />
                </div>
                <h1 className="text-[20px] font-extrabold tracking-tight text-[#0d3563]">
                  Verificando seu e-mail…
                </h1>
                <p className="mt-3 text-[13.5px] leading-relaxed text-[#4a6179]">
                  Aguarde um instante enquanto confirmamos sua conta.
                </p>
              </>
            )}

            {estado === 'sucesso' && (
              <>
                <div
                  aria-hidden="true"
                  className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full"
                  style={{ background: 'rgba(24,96,168,0.10)' }}
                >
                  <CheckCircle2 className="h-7 w-7 text-[#1860a8]" />
                </div>
                <h1 className="text-[20px] font-extrabold tracking-tight text-[#0d3563]">
                  E-mail confirmado ✔
                </h1>
                <p className="mt-3 text-[13.5px] leading-relaxed text-[#4a6179]">
                  Sua conta foi ativada. Agora você já pode entrar no Simulador de Lances com seu
                  e-mail e sua senha.
                </p>
              </>
            )}

            {estado === 'erro' && (
              <>
                <div
                  aria-hidden="true"
                  className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full"
                  style={{ background: 'rgba(190,30,45,0.08)' }}
                >
                  <XCircle className="h-7 w-7 text-[#be1e2d]" />
                </div>
                <h1 className="text-[20px] font-extrabold tracking-tight text-[#0d3563]">
                  Não foi possível confirmar o e-mail
                </h1>
                <p className="mt-3 text-[13.5px] leading-relaxed text-[#4a6179]">
                  Este link de confirmação é inválido, expirou ou já foi usado. Volte ao login: se a
                  sua conta ainda não estiver confirmada, a tela de login envia um novo e-mail de
                  confirmação.
                </p>
              </>
            )}

            <div className="mt-6">
              <Button
                type="button"
                variant={estado === 'sucesso' ? 'default' : 'outline'}
                disabled={estado === 'verificando'}
                onClick={irParaLogin}
                className={
                  estado === 'sucesso' ? 'w-full font-bold text-white' : 'w-full font-bold'
                }
                style={
                  estado === 'sucesso'
                    ? {
                        background:
                          'linear-gradient(135deg, #0d3563 0%, #1860a8 62%, #14508c 100%)',
                      }
                    : undefined
                }
              >
                {estado === 'sucesso' ? 'Ir para o login' : 'Voltar ao login'}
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
