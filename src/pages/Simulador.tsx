import { useCallback, useEffect, useMemo, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/use-toast'
import { AlertTriangle, Check, Plus, Save, Trash2 } from 'lucide-react'
import { calcular, type ResultadoLance } from '@/lib/lances/engine'
import {
  ETAPAS,
  RESULTADOS,
  atualizarLicitacao,
  carregarParametros,
  criarLicitacao,
  ehVencedor,
  excluirLicitacao,
  excluirRodada,
  listarLicitacoes,
  listarRodadas,
  nomeEtapa,
  nomeResultado,
  paraParametros,
  salvarParametros,
  salvarRodada,
  temResultado,
  type Licitacao,
  type ParametrosSalvos,
  type Rodada,
} from '@/lib/lances/dados'
import Cronometros, { type Cronometro } from '@/components/lances/Cronometros'
import Relatorios from '@/components/lances/Relatorios'
const brl = (v: number | null | undefined) =>
  v == null || Number.isNaN(v)
    ? '—'
    : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

const pct = (v: number | null | undefined) =>
  v == null || Number.isNaN(v)
    ? '—'
    : `${(v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`

const num = (v: string) => {
  if (!v) return 0
  const s = v.replace(/[R$\s%]/g, '')
  if (s.includes(',')) return Number(s.replace(/\./g, '').replace(',', '.')) || 0
  return Number(s) || 0
}

export default function SimuladorPage() {
  const { toast } = useToast()
  const [user, setUser] = useState(pb.authStore.model)
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [entrando, setEntrando] = useState(false)

  const [lista, setLista] = useState<Licitacao[]>([])
  const [atual, setAtual] = useState<Licitacao | null>(null)
  const [rodadas, setRodadas] = useState<Rodada[]>([])
  const [params, setParams] = useState<ParametrosSalvos | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [salvando, setSalvando] = useState(false)

  // formulário da licitação em edição
  const [form, setForm] = useState({
    certame: '',
    orgao: '',
    plataforma: '',
    sessao: '',
    inicial: '',
    orcamento: '',
    intervalo: '',
    tipo_intervalo: 'R$' as 'R$' | '%',
    extra: '',
    piso: '',
    objeto: 'Obras/Serviços de Engenharia',
    criterio: 'Menor preço',
    modo: 'Aberto',
  })
  const [lanceConcorrente, setLanceConcorrente] = useState('')
  const [valorObra, setValorObra] = useState('')

  useEffect(() => {
    const unsub = pb.authStore.onChange(() => setUser(pb.authStore.model))
    return () => unsub()
  }, [])

  const recarregar = useCallback(async () => {
    if (!pb.authStore.model) return
    setCarregando(true)
    try {
      const [ls, ps] = await Promise.all([listarLicitacoes(), carregarParametros()])
      setLista(ls)
      setParams(ps)
    } catch (e: any) {
      toast({ title: 'Não foi possível carregar', description: e?.message, variant: 'destructive' })
    } finally {
      setCarregando(false)
    }
  }, [toast])

  useEffect(() => {
    if (user) recarregar()
  }, [user, recarregar])

  async function entrar() {
    setEntrando(true)
    try {
      await pb.collection('users').authWithPassword(email, senha)
      toast({ title: 'Entrou', description: 'Seus dados agora ficam salvos no banco.' })
    } catch (e: any) {
      toast({
        title: 'Não entrou',
        description: e?.message ?? 'Confira e-mail e senha',
        variant: 'destructive',
      })
    } finally {
      setEntrando(false)
    }
  }

  async function criarConta() {
    setEntrando(true)
    try {
      await pb.collection('users').create({ email, password: senha, passwordConfirm: senha })
      await pb.collection('users').authWithPassword(email, senha)
      toast({ title: 'Conta criada', description: 'Bem-vindo. Já pode salvar licitações.' })
    } catch (e: any) {
      toast({ title: 'Não criou a conta', description: e?.message, variant: 'destructive' })
    } finally {
      setEntrando(false)
    }
  }

  function carregarNoForm(l: Licitacao) {
    setForm({
      certame: l.certame ?? '',
      orgao: l.orgao ?? '',
      plataforma: l.plataforma ?? '',
      sessao: l.sessao ?? '',
      inicial: l.inicial ? String(l.inicial).replace('.', ',') : '',
      orcamento: l.orcamento ? String(l.orcamento).replace('.', ',') : '',
      intervalo: l.intervalo ? String(l.intervalo).replace('.', ',') : '',
      tipo_intervalo: (l.tipo_intervalo as 'R$' | '%') ?? 'R$',
      extra: l.extra ? String(l.extra).replace('.', ',') : '',
      piso: l.piso ? String(l.piso).replace('.', ',') : '',
      objeto: l.objeto ?? 'Obras/Serviços de Engenharia',
      criterio: l.criterio ?? 'Menor preço',
      modo: l.modo ?? 'Aberto',
    })
  }

  /* ---------- SALVAR LICITAÇÃO (o botão que faltava) ---------- */
  async function salvarLicitacao() {
    if (!pb.authStore.model) {
      toast({
        title: 'Entre primeiro',
        description: 'Sem login não há onde salvar.',
        variant: 'destructive',
      })
      return
    }
    if (!form.certame.trim()) {
      toast({
        title: 'Informe o certame',
        description: 'Ex.: Concorrência nº 015/2026',
        variant: 'destructive',
      })
      return
    }
    setSalvando(true)
    try {
      const dados = {
        certame: form.certame.trim(),
        orgao: form.orgao.trim(),
        plataforma: form.plataforma.trim(),
        sessao: form.sessao.trim(),
        inicial: num(form.inicial),
        orcamento: num(form.orcamento),
        intervalo: num(form.intervalo),
        tipo_intervalo: form.tipo_intervalo,
        extra: num(form.extra),
        piso: num(form.piso),
        objeto: form.objeto,
        criterio: form.criterio,
        modo: form.modo,
      }
      let reg: Licitacao
      if (atual) {
        reg = await atualizarLicitacao(atual.id, dados)
      } else {
        reg = await criarLicitacao(dados)
      }
      setAtual(reg)
      await recarregar()
      const rs = await listarRodadas(reg.id)
      setRodadas(rs)
      toast({
        title: atual ? 'Licitação atualizada' : 'Licitação salva',
        description: `${reg.certame} — fica gravada no banco, não no navegador.`,
      })
    } catch (e: any) {
      toast({ title: 'Não salvou', description: e?.message, variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  async function abrirLicitacao(l: Licitacao) {
    setAtual(l)
    carregarNoForm(l)
    const rs = await listarRodadas(l.id)
    setRodadas(rs)
  }

  async function nova() {
    setAtual(null)
    setRodadas([])
    setForm({
      certame: '',
      orgao: '',
      plataforma: '',
      sessao: '',
      inicial: '',
      orcamento: '',
      intervalo: '',
      tipo_intervalo: 'R$',
      extra: '',
      piso: '',
      objeto: 'Obras/Serviços de Engenharia',
      criterio: 'Menor preço',
      modo: 'Aberto',
    })
  }

  const parametrosMotor = useMemo(() => paraParametros(atual ?? {}), [atual])

  const resultado: ResultadoLance = useMemo(() => {
    const ultimo = rodadas.length ? rodadas[rodadas.length - 1].nosso_lance : null
    return calcular(parametrosMotor, num(lanceConcorrente), ultimo ? Number(ultimo) : null)
  }, [parametrosMotor, lanceConcorrente, rodadas])

  /* ---------- registrar rodada ---------- */
  async function registrar() {
    if (!atual) {
      toast({
        title: 'Salve a licitação primeiro',
        description: 'A rodada precisa de uma licitação no banco.',
        variant: 'destructive',
      })
      return
    }
    const conc = num(lanceConcorrente)
    if (!(conc > 0)) {
      toast({ title: 'Informe o lance do concorrente', variant: 'destructive' })
      return
    }
    setSalvando(true)
    try {
      const numero = rodadas.length + 1
      await salvarRodada(atual.id, numero, {
        concorrente: conc,
        valor_obra: num(valorObra) || conc,
        nosso_lance: resultado.sugerido ?? 0,
        reducao: resultado.reducao ?? 0,
        desc_concorrente: resultado.descConcPct ?? 0,
        nosso_desconto: resultado.nossoDescPct ?? 0,
        folga_piso: resultado.folga ?? 0,
        codigo: resultado.cod,
        alerta: resultado.alerta,
      })
      const rs = await listarRodadas(atual.id)
      setRodadas(rs)
      setLanceConcorrente('')
      setValorObra('')
      // atualiza o resumo da licitação
      const menores = rs.map((r) => Number(r.nosso_lance)).filter((v) => v > 0)
      const concs = rs.map((r) => Number(r.concorrente)).filter((v) => v > 0)
      await atualizarLicitacao(atual.id, {
        rodadas_count: rs.length,
        travadas: rs.filter((r) => r.codigo === 'PISO').length,
        menor_nosso: menores.length ? Math.min(...menores) : 0,
        menor_concorrente: concs.length ? Math.min(...concs) : 0,
      })
      await recarregar()
      toast({ title: `Rodada ${numero} gravada` })
    } catch (e: any) {
      toast({ title: 'Não gravou a rodada', description: e?.message, variant: 'destructive' })
    } finally {
      setSalvando(false)
    }
  }

  async function definirResultado(l: Licitacao, r: string) {
    const etapaSugerida =
      r === 'VENCEDOR'
        ? 'CONTRATO'
        : r === 'EM_RECURSO'
          ? 'RECURSO'
          : r.startsWith('PERDIDA')
            ? 'PERDIDA'
            : l.etapa
    await atualizarLicitacao(l.id, {
      resultado: r as any,
      etapa: etapaSugerida as any,
      valor_fechado: r === 'VENCEDOR' ? l.inicial : 0,
      arquivada_em: new Date().toISOString(),
    })
    await recarregar()
    toast({ title: 'Resultado gravado', description: `${l.certame}: ${nomeResultado(r)}` })
  }

  async function mudarEtapa(l: Licitacao, campo: 'etapa' | 'prazo' | 'prazo_obs', valor: string) {
    await atualizarLicitacao(l.id, { [campo]: valor } as any)
    setLista((ls) => ls.map((x) => (x.id === l.id ? { ...x, [campo]: valor } : x)))
  }

  async function apagarLicitacao(l: Licitacao) {
    if (!confirm(`Excluir "${l.certame}" e todas as rodadas dela?`)) return
    await excluirLicitacao(l.id)
    if (atual?.id === l.id) await nova()
    await recarregar()
    toast({ title: 'Licitação excluída' })
  }

  async function salvarCronos(listaCronos: Cronometro[], som: boolean) {
    if (!pb.authStore.model) return
    const novo = await salvarParametros({ cronometros: listaCronos, cronometro_som: som })
    setParams(novo)
  }

  /* ---------- indicadores ---------- */
  const indicadores = useMemo(() => {
    const total = lista.length
    const vencidas = lista.filter(ehVencedor)
    const decididas = lista.filter(temResultado)
    const valorDisputado = lista.reduce((a, l) => a + (Number(l.inicial) || 0), 0)
    const valorGanho = vencidas.reduce((a, l) => a + (Number(l.inicial) || 0), 0)
    const taxa = total ? vencidas.length / total : 0
    const eficiencia = valorDisputado ? valorGanho / valorDisputado : 0
    return {
      total,
      vencidas: vencidas.length,
      decididas: decididas.length,
      valorDisputado,
      valorGanho,
      taxa,
      eficiencia,
    }
  }, [lista])

  if (!user) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-6">
        <div>
          <h1 className="text-2xl font-bold text-primary">Simulador de Lances</h1>
          <p className="text-sm text-muted-foreground">
            Entre para que as licitações, as rodadas e os indicadores fiquem salvos no banco — e não
            no navegador de um computador só.
          </p>
        </div>
        <Card className="space-y-3 p-4">
          <div>
            <Label>E-mail</Label>
            <Input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              type="email"
              autoComplete="email"
            />
          </div>
          <div>
            <Label>Senha</Label>
            <Input
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              type="password"
              autoComplete="current-password"
            />
          </div>
          <div className="flex gap-2">
            <Button className="flex-1" onClick={entrar} disabled={entrando}>
              Entrar
            </Button>
            <Button variant="outline" onClick={criarConta} disabled={entrando}>
              Criar conta
            </Button>
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl p-4">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-primary">Simulador de Lances — Planner</h1>
          <p className="text-xs text-muted-foreground">Dados no banco · {user.email as string}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={recarregar} disabled={carregando}>
            Recarregar
          </Button>
          <Button variant="ghost" size="sm" onClick={() => pb.authStore.clear()}>
            Sair
          </Button>
        </div>
      </header>

      <Tabs defaultValue="disputa">
        <TabsList className="mb-3 flex w-full flex-wrap justify-start">
          <TabsTrigger value="disputa">1 · Disputa</TabsTrigger>
          <TabsTrigger value="historico">2 · Histórico</TabsTrigger>
          <TabsTrigger value="acompanhamento">3 · Acompanhamento</TabsTrigger>
          <TabsTrigger value="indicadores">4 · Indicadores</TabsTrigger>
          <TabsTrigger value="relatorios">5 · Relatórios</TabsTrigger>
        </TabsList>

        {/* ================= DISPUTA ================= */}
        <TabsContent value="disputa" className="space-y-4">
          <Cronometros
            cronometros={params?.cronometros ?? []}
            som={params?.cronometro_som ?? true}
            onSalvar={salvarCronos}
          />

          <Card className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">Dados da licitação</h2>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={nova}>
                  <Plus className="mr-1 h-4 w-4" />
                  Nova
                </Button>
                <Button size="sm" onClick={salvarLicitacao} disabled={salvando}>
                  <Save className="mr-1 h-4 w-4" />
                  {atual ? 'Salvar alterações' : 'Salvar licitação'}
                </Button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="lg:col-span-2">
                <Label>Certame *</Label>
                <Input
                  value={form.certame}
                  onChange={(e) => setForm({ ...form, certame: e.target.value })}
                  placeholder="Concorrência nº 015/2026"
                />
              </div>
              <div>
                <Label>Órgão</Label>
                <Input
                  value={form.orgao}
                  onChange={(e) => setForm({ ...form, orgao: e.target.value })}
                  placeholder="Prefeitura de..."
                />
              </div>
              <div>
                <Label>Plataforma</Label>
                <Input
                  value={form.plataforma}
                  onChange={(e) => setForm({ ...form, plataforma: e.target.value })}
                  placeholder="Licitar Digital"
                />
              </div>
              <div>
                <Label>Sessão</Label>
                <Input
                  value={form.sessao}
                  onChange={(e) => setForm({ ...form, sessao: e.target.value })}
                  placeholder="dd/mm/aaaa hh:mm"
                />
              </div>
              <div>
                <Label>Valor licitado (R$)</Label>
                <Input
                  value={form.inicial}
                  onChange={(e) => setForm({ ...form, inicial: e.target.value })}
                  placeholder="1.294.736,68"
                />
              </div>
              <div>
                <Label>Orçamento estimado (R$)</Label>
                <Input
                  value={form.orcamento}
                  onChange={(e) => setForm({ ...form, orcamento: e.target.value })}
                  placeholder="base dos 75%/85%"
                />
              </div>
              <div>
                <Label>Intervalo mínimo</Label>
                <div className="flex gap-2">
                  <Input
                    value={form.intervalo}
                    onChange={(e) => setForm({ ...form, intervalo: e.target.value })}
                  />
                  <Select
                    value={form.tipo_intervalo}
                    onValueChange={(v) => setForm({ ...form, tipo_intervalo: v as 'R$' | '%' })}
                  >
                    <SelectTrigger className="w-20">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="R$">R$</SelectItem>
                      <SelectItem value="%">%</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label>Piso interno (R$)</Label>
                <Input
                  value={form.piso}
                  onChange={(e) => setForm({ ...form, piso: e.target.value })}
                  placeholder="abaixo disto não ofertar"
                />
              </div>
            </div>
            {atual && (
              <p className="text-xs text-emerald-700">
                <Check className="mr-1 inline h-3 w-3" />
                Gravada no banco: {atual.certame} · {rodadas.length} rodada(s)
              </p>
            )}
          </Card>

          <Card className="space-y-3 p-4">
            <h2 className="font-semibold">Lance da rodada</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Lance do concorrente (R$)</Label>
                <Input
                  value={lanceConcorrente}
                  onChange={(e) => setLanceConcorrente(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && registrar()}
                  placeholder="0,00"
                  className="h-12 text-lg font-bold"
                />
              </div>
              <div>
                <Label>Valor da obra do concorrente (opcional)</Label>
                <Input
                  value={valorObra}
                  onChange={(e) => setValorObra(e.target.value)}
                  placeholder="se ficar vazio, usa o lance"
                />
              </div>
            </div>
            <Button onClick={registrar} disabled={salvando}>
              Calcular e registrar
            </Button>

            <div className="rounded-lg border bg-primary/5 p-4">
              <div className="text-xs uppercase text-muted-foreground">
                Valor para inserir na plataforma
              </div>
              <div className="text-3xl font-bold text-primary">
                {resultado.sugerido ? brl(resultado.sugerido) : '—'}
              </div>
              <div className="text-xs">
                {resultado.cod === 'PISO' || resultado.cod === 'INEX' ? (
                  <Badge variant="destructive" className="mt-1">
                    <AlertTriangle className="mr-1 h-3 w-3" />
                    {resultado.alerta}
                  </Badge>
                ) : resultado.cod === 'GARANTIA' ? (
                  <Badge className="mt-1 bg-amber-500">{resultado.alerta}</Badge>
                ) : (
                  <span className="text-muted-foreground">{resultado.alerta}</span>
                )}
              </div>
              {resultado.folga != null && (
                <div className="mt-1 text-xs text-muted-foreground">
                  Folga até o piso: {brl(resultado.folga)} · {pct(resultado.pctOrcamento)} do
                  orçamento
                </div>
              )}
            </div>

            {rodadas.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="p-2">#</th>
                      <th className="p-2">Concorrente</th>
                      <th className="p-2">Nosso lance</th>
                      <th className="p-2">Redução</th>
                      <th className="p-2">Alerta</th>
                      <th className="p-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {rodadas.map((r) => (
                      <tr key={r.id} className="border-t">
                        <td className="p-2">{r.numero}</td>
                        <td className="p-2">{brl(Number(r.concorrente))}</td>
                        <td className="p-2 font-semibold">{brl(Number(r.nosso_lance))}</td>
                        <td className="p-2">{brl(Number(r.reducao))}</td>
                        <td className="p-2 text-xs">
                          <Badge
                            variant={
                              r.codigo === 'PISO' || r.codigo === 'INEX'
                                ? 'destructive'
                                : 'secondary'
                            }
                          >
                            {r.alerta}
                          </Badge>
                        </td>
                        <td className="p-2">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6"
                            onClick={async () => {
                              await excluirRodada(r.id)
                              if (atual) setRodadas(await listarRodadas(atual.id))
                            }}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </TabsContent>

        {/* ================= HISTÓRICO ================= */}
        <TabsContent value="historico" className="space-y-3">
          <Card className="p-4">
            <h2 className="mb-1 font-semibold">Licitações salvas</h2>
            <p className="mb-3 text-xs text-muted-foreground">
              Tudo o que você salvar aqui grava no banco: fechar o navegador, trocar de computador
              ou limpar o cache não apaga.
            </p>
            {lista.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nenhuma licitação salva ainda. Preencha os dados na aba Disputa e clique em{' '}
                <strong>Salvar licitação</strong>.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="p-2">Certame</th>
                      <th className="p-2">Valor</th>
                      <th className="p-2">Rodadas</th>
                      <th className="p-2">Resultado</th>
                      <th className="p-2">Ação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lista.map((l) => (
                      <tr key={l.id} className="border-t">
                        <td className="p-2">
                          <button
                            className="text-left font-semibold text-primary hover:underline"
                            onClick={() => abrirLicitacao(l)}
                          >
                            {l.certame}
                          </button>
                          <div className="text-xs text-muted-foreground">{l.orgao}</div>
                        </td>
                        <td className="p-2">{brl(Number(l.inicial))}</td>
                        <td className="p-2">{l.rodadas_count ?? 0}</td>
                        <td className="p-2">
                          <Select value={l.resultado} onValueChange={(v) => definirResultado(l, v)}>
                            <SelectTrigger className="h-8 w-[190px] text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {RESULTADOS.map((r) => (
                                <SelectItem key={r.id} value={r.id}>
                                  {r.nome}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </td>
                        <td className="p-2">
                          <Button size="icon" variant="ghost" onClick={() => apagarLicitacao(l)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </TabsContent>

        {/* ================= ACOMPANHAMENTO ================= */}
        <TabsContent value="acompanhamento" className="space-y-3">
          <Card className="p-4">
            <h2 className="mb-3 font-semibold">Etapas das licitações</h2>
            {lista.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nada para acompanhar ainda.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="p-2">Certame</th>
                      <th className="p-2">Etapa</th>
                      <th className="p-2">Prazo</th>
                      <th className="p-2">Observação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lista.map((l) => (
                      <tr key={l.id} className="border-t align-top">
                        <td className="p-2 font-medium">{l.certame}</td>
                        <td className="p-2">
                          <Select value={l.etapa} onValueChange={(v) => mudarEtapa(l, 'etapa', v)}>
                            <SelectTrigger className="h-8 w-[200px] text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {ETAPAS.map((e) => (
                                <SelectItem key={e.id} value={e.id}>
                                  {e.nome}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </td>
                        <td className="p-2">
                          <Input
                            className="h-8 w-[130px] text-xs"
                            defaultValue={l.prazo}
                            onBlur={(e) => mudarEtapa(l, 'prazo', e.target.value)}
                            placeholder="dd/mm"
                          />
                        </td>
                        <td className="p-2">
                          <Textarea
                            className="min-h-[34px] text-xs"
                            defaultValue={l.prazo_obs}
                            onBlur={(e) => mudarEtapa(l, 'prazo_obs', e.target.value)}
                            placeholder="protocolo, pendência…"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </TabsContent>

        {/* ================= INDICADORES ================= */}
        <TabsContent value="indicadores" className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Card className="p-4">
              <div className="text-xs uppercase text-muted-foreground">Licitações</div>
              <div className="text-2xl font-bold">{indicadores.total}</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs uppercase text-muted-foreground">Vencidas</div>
              <div className="text-2xl font-bold text-emerald-600">{indicadores.vencidas}</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs uppercase text-muted-foreground">Taxa de vitória</div>
              <div className="text-2xl font-bold">{pct(indicadores.taxa)}</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs uppercase text-muted-foreground">Valor disputado</div>
              <div className="text-xl font-bold">{brl(indicadores.valorDisputado)}</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs uppercase text-muted-foreground">Valor ganho</div>
              <div className="text-xl font-bold text-emerald-600">
                {brl(indicadores.valorGanho)}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs uppercase text-muted-foreground">Eficiência</div>
              <div className="text-2xl font-bold">{pct(indicadores.eficiencia)}</div>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="relatorios" className="space-y-3">
          <Relatorios licitacoes={lista} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
