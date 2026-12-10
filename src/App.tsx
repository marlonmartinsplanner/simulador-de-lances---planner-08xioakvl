/* Main App Component - Handles routing (using react-router-dom), query client and other providers - use this file to add all routes */
import { useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { ClientResponseError } from 'pocketbase'
import { toast } from 'sonner'
import { Toaster } from '@/components/ui/toaster'
import { Toaster as Sonner } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Loader2 } from 'lucide-react'
import NotFound from './pages/NotFound'
import Layout from './components/Layout'
import SimuladorPage from './pages/Simulador'
import TelaLogin, { usuarioPlannerDeRecord, type UsuarioPlanner } from './pages/TelaLogin'
import VerificarEmail from './pages/VerificarEmail'
import RedefinirSenha from './pages/RedefinirSenha'
import pb from '@/lib/pocketbase/client'

// ONLY IMPORT AND RENDER WORKING PAGES, NEVER ADD PLACEHOLDER COMPONENTS OR PAGES IN THIS FILE
// AVOID REMOVING ANY CONTEXT PROVIDERS FROM THIS FILE (e.g. TooltipProvider, Toaster, Sonner)

const App = () => {
  // Sessão: o PocketBase guarda o token no localStorage (pb_auth), então o
  // usuário continua logado ao recarregar. Enquanto restauramos, mostra "…".
  const [usuario, setUsuario] = useState<UsuarioPlanner | null>(null)
  const [restaurando, setRestaurando] = useState(true)

  useEffect(() => {
    const restaurar = async () => {
      // Sessão expirada → login silencioso: matamos QUALQUER toast antigo que
      // possa ter ficado de uma sessão anterior (nenhuma mensagem pode sobreviver
      // à troca de tela — nem de conexão, nem de "senha incorreta").
      toast.dismiss()

      if (pb.authStore.isValid) {
        try {
          // Confere se o token ainda vale no servidor (pode ter expirado).
          const u = await pb.collection('users').authRefresh()
          const r = u.record
          // v0.0.83: mesmo alinhamento do login fresco — is_master e pode_* reais
          // do record vão para o objeto entregue ao simulador (senão a aba
          // "Gestão de usuários" sumia ao recarregar a página com sessão salva).
          setUsuario(usuarioPlannerDeRecord(r, r.email))
        } catch (err) {
          // O servidor RESPONDEU com um status HTTP (401 = token expirado,
          // 400/403 = sessão recusada): NÃO é falha de rede — é apenas "sem
          // sessão válida". Limpa o token e segue para o login em silêncio,
          // sem nenhum aviso de conexão (a tela de login só mostra esse
          // aviso quando a requisição NÃO recebe resposta HTTP — ver
          // ehFalhaRede() em lib/pocketbase/errors).
          if (err instanceof ClientResponseError && err.status > 0) {
            pb.authStore.clear()
            setRestaurando(false)
            return
          }
          // Sem resposta HTTP (status 0 / fetch rejeitado / timeout): também
          // não mostramos toast aqui — o usuário tenta de novo ao entrar.
          pb.authStore.clear()
        }
      }
      setRestaurando(false)
    }
    void restaurar()
  }, [])

  function sair() {
    pb.authStore.clear()
    setUsuario(null)
  }

  if (restaurando) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Loader2 className="animate-spin text-[#1860a8]" aria-hidden="true" />
        <span className="sr-only">Restaurando sessão…</span>
      </div>
    )
  }

  return (
    <BrowserRouter>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <Routes>
          <Route element={<Layout />}>
            {usuario ? (
              <Route path="/" element={<SimuladorPage usuario={usuario} onSair={sair} />} />
            ) : (
              <Route path="*" element={<TelaLogin onEntrou={setUsuario} />} />
            )}
            {/* ADD ALL CUSTOM ROUTES MUST BE ADDED HERE */}
          </Route>
          {/* Link do e-mail de confirmação do PocketBase (?token=...) */}
          <Route path="/verify-email" element={<VerificarEmail />} />
          {/* Link do e-mail de redefinição de senha do PocketBase (?token=...) */}
          <Route path="/reset-password" element={<RedefinirSenha />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </TooltipProvider>
    </BrowserRouter>
  )
}

export default App
