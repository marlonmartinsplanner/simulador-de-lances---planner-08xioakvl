import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card } from '@/components/ui/card'
import { Pencil, Plus, RotateCcw, Play, Trash2 } from 'lucide-react'

export interface Cronometro {
  id: string
  nome: string
  min: number
  seg: number
  aviso: number
}

interface Props {
  cronometros: Cronometro[]
  som: boolean
  onSalvar: (lista: Cronometro[], som: boolean) => void
}

/* tom isolado via WebAudio — sem arquivo externo */
function tom(freq: number, dur: number, vol: number, tipo: OscillatorType = 'sine') {
  try {
    const AC = window.AudioContext || (window as any).webkitAudioContext
    if (!AC) return
    if (!(window as any).__ac) (window as any).__ac = new AC()
    const ac: AudioContext = (window as any).__ac
    if (ac.state === 'suspended') ac.resume()
    const t0 = ac.currentTime
    const osc = ac.createOscillator()
    const g = ac.createGain()
    osc.type = tipo
    osc.frequency.setValueAtTime(freq, t0)
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.exponentialRampToValueAtTime(Math.max(0.02, vol), t0 + 0.015)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    osc.connect(g)
    g.connect(ac.destination)
    osc.start(t0)
    osc.stop(t0 + dur + 0.05)
  } catch {
    /* navegador sem áudio: segue sem som */
  }
}

function aviso() {
  tom(880, 0.13, 0.3)
  setTimeout(() => tom(880, 0.13, 0.3), 210)
  setTimeout(() => tom(1180, 0.2, 0.34), 420)
}

function fmt(total: number) {
  const s = Math.max(0, Math.ceil(total))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
}

function duracao(c: Cronometro) {
  return Math.max(1, c.min * 60 + c.seg)
}

export default function Cronometros({ cronometros, som, onSalvar }: Props) {
  const [lista, setLista] = useState<Cronometro[]>(cronometros)
  const [rodando, setRodando] = useState<Record<string, number>>({})
  const [resta, setResta] = useState<Record<string, number>>({})
  const [avisado, setAvisado] = useState<Record<string, boolean>>({})
  const [editando, setEditando] = useState<string | null>(null)
  const [somLocal, setSomLocal] = useState(som)
  const timers = useRef<Record<string, number>>({})
  const ultimoSeg = useRef<Record<string, number>>({})

  useEffect(() => {
    setLista(cronometros)
    const inicial: Record<string, number> = {}
    cronometros.forEach((c) => (inicial[c.id] = duracao(c)))
    setResta(inicial)
  }, [cronometros])

  useEffect(() => {
    return () => {
      Object.values(timers.current).forEach((t) => window.clearInterval(t))
    }
  }, [])

  function parar(id: string) {
    if (timers.current[id]) {
      window.clearInterval(timers.current[id])
      delete timers.current[id]
    }
    setRodando((r) => ({ ...r, [id]: 0 }))
  }

  /* cada clique em Iniciar ZERA o relógio */
  function iniciar(c: Cronometro) {
    parar(c.id)
    const total = duracao(c)
    setResta((r) => ({ ...r, [c.id]: total }))
    setAvisado((a) => ({ ...a, [c.id]: false }))
    setRodando((r) => ({ ...r, [c.id]: 1 }))
    ultimoSeg.current[c.id] = -1

    let restante = total
    timers.current[c.id] = window.setInterval(() => {
      restante -= 0.25
      const limiteAviso = c.aviso > 0 ? c.aviso : 15
      if (restante <= 0) {
        restante = 0
        if (timers.current[c.id]) {
          window.clearInterval(timers.current[c.id])
          delete timers.current[c.id]
        }
        setRodando((r) => ({ ...r, [c.id]: 0 }))
        if (somLocal) aviso()
        setResta((r) => ({ ...r, [c.id]: 0 }))
        return
      }
      setResta((r) => ({ ...r, [c.id]: restante }))
      setAvisado((a) => {
        if (!a[c.id] && restante <= limiteAviso) {
          if (somLocal) aviso()
          return { ...a, [c.id]: true }
        }
        return a
      })
      if (somLocal && restante <= limiteAviso) {
        const seg = Math.ceil(restante)
        if (ultimoSeg.current[c.id] !== seg) {
          ultimoSeg.current[c.id] = seg
          tom(seg <= 3 ? 1400 : 920, 0.07, 0.2, 'square')
        }
      }
    }, 250)
  }

  function zerar(c: Cronometro) {
    parar(c.id)
    setResta((r) => ({ ...r, [c.id]: duracao(c) }))
    setAvisado((a) => ({ ...a, [c.id]: false }))
  }

  function aplicar(c: Cronometro) {
    const min = Math.max(0, Math.min(180, Number(c.min) || 0))
    const seg = Math.max(0, Math.min(59, Number(c.seg) || 0))
    const dur = min * 60 + seg
    const atualizado: Cronometro = {
      ...c,
      nome: (c.nome || 'Cronômetro').slice(0, 28),
      min: dur ? min : 1,
      seg: dur ? seg : 0,
      aviso: Math.max(0, Math.min(dur || 60, Number(c.aviso) || 0)),
    }
    const nova = lista.map((x) => (x.id === c.id ? atualizado : x))
    setLista(nova)
    onSalvar(nova, somLocal)
    zerar(atualizado)
    setEditando(null)
  }

  function novo() {
    const c: Cronometro = {
      id: `c${Date.now().toString(36)}`,
      nome: `Cronômetro ${lista.length + 1}`,
      min: 5,
      seg: 0,
      aviso: 15,
    }
    const nova = [...lista, c]
    setLista(nova)
    setResta((r) => ({ ...r, [c.id]: duracao(c) }))
    onSalvar(nova, somLocal)
    setEditando(c.id)
  }

  function remover(id: string) {
    if (lista.length <= 1) return
    parar(id)
    const nova = lista.filter((x) => x.id !== id)
    setLista(nova)
    onSalvar(nova, somLocal)
  }

  function alterar(id: string, campo: keyof Cronometro, valor: string | number) {
    setLista((l) => l.map((x) => (x.id === id ? { ...x, [campo]: valor } : x)))
  }

  return (
    <div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {lista.map((c) => {
          const total = duracao(c)
          const atual = resta[c.id] ?? total
          const avisoSeg = c.aviso > 0 ? c.aviso : 15
          const critico = atual > 0 && atual <= avisoSeg
          const esgotado = atual === 0
          return (
            <Card
              key={c.id}
              className={[
                'p-3 text-center transition-all',
                critico || esgotado
                  ? 'border-red-500 bg-red-50 ring-2 ring-red-200'
                  : 'bg-gradient-to-b from-white to-slate-50',
              ].join(' ')}
            >
              <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                {c.nome}
              </div>
              <div
                className={[
                  'my-1 font-bold tabular-nums text-4xl',
                  critico || esgotado ? 'animate-pulse text-red-600' : 'text-primary',
                ].join(' ')}
              >
                {fmt(atual)}
              </div>
              <div className="min-h-[14px] text-[10px] text-muted-foreground">
                {esgotado
                  ? 'tempo esgotado'
                  : critico
                    ? `últimos ${avisoSeg}s`
                    : rodando[c.id]
                      ? 'em contagem'
                      : `duração ${fmt(total)} · aviso ${c.aviso}s`}
              </div>

              <div className="mt-2 flex flex-wrap justify-center gap-1">
                <Button size="sm" className="h-7 px-2 text-xs" onClick={() => iniciar(c)}>
                  <Play className="mr-1 h-3 w-3" />
                  {rodando[c.id] ? 'Reiniciar' : 'Iniciar'}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 px-2 text-xs"
                  onClick={() => zerar(c)}
                >
                  <RotateCcw className="mr-1 h-3 w-3" />
                  Zerar
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs"
                  onClick={() => setEditando(editando === c.id ? null : c.id)}
                >
                  <Pencil className="mr-1 h-3 w-3" />
                  Editar
                </Button>
              </div>

              {editando === c.id && (
                <div className="mt-2 space-y-2 border-t border-dashed pt-2 text-left">
                  <div>
                    <Label className="text-[10px]">Nome</Label>
                    <Input
                      className="h-8 text-xs"
                      value={c.nome}
                      maxLength={28}
                      onChange={(e) => alterar(c.id, 'nome', e.target.value)}
                    />
                  </div>
                  <div className="flex items-end gap-1">
                    <div className="flex-1">
                      <Label className="text-[10px]">Min</Label>
                      <Input
                        type="number"
                        className="h-8 text-xs"
                        min={0}
                        max={180}
                        value={c.min}
                        onChange={(e) => alterar(c.id, 'min', Number(e.target.value))}
                      />
                    </div>
                    <div className="flex-1">
                      <Label className="text-[10px]">Seg</Label>
                      <Input
                        type="number"
                        className="h-8 text-xs"
                        min={0}
                        max={59}
                        value={c.seg}
                        onChange={(e) => alterar(c.id, 'seg', Number(e.target.value))}
                      />
                    </div>
                    <div className="flex-1">
                      <Label className="text-[10px]">Aviso (s)</Label>
                      <Input
                        type="number"
                        className="h-8 text-xs"
                        min={0}
                        max={600}
                        value={c.aviso}
                        onChange={(e) => alterar(c.id, 'aviso', Number(e.target.value))}
                      />
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Button size="sm" className="h-7 flex-1 text-xs" onClick={() => aplicar(c)}>
                      Aplicar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      onClick={() => remover(c.id)}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          )
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button size="sm" variant="outline" onClick={novo}>
          <Plus className="mr-1 h-3.5 w-3.5" />
          Novo cronômetro
        </Button>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={somLocal}
            onChange={(e) => {
              setSomLocal(e.target.checked)
              onSalvar(lista, e.target.checked)
            }}
          />
          som na contagem final
        </label>
      </div>
    </div>
  )
}
