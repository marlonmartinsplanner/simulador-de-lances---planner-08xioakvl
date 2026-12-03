import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Printer, Download } from 'lucide-react'
import {
  RESULTADOS,
  ehVencedor,
  nomeEtapa,
  nomeResultado,
  temResultado,
  type Licitacao,
} from '@/lib/lances/dados'

const brl = (v: number | null | undefined) =>
  v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const pctv = (v: number | null | undefined) =>
  v == null
    ? '—'
    : `${(v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
/* número para CSV pt-BR: vírgula decimal e SEM ponto de milhar, senão o Excel lê como texto */
const csvNum = (v: number | null | undefined, dec = 2) =>
  v == null || Number.isNaN(Number(v)) ? '' : Number(v).toFixed(dec).replace('.', ',')

interface Props {
  licitacoes: Licitacao[]
}

export default function Relatorios({ licitacoes }: Props) {
  const hoje = new Date()
  const [de, setDe] = useState(`${hoje.getFullYear()}-01-01`)
  const [ate, setAte] = useState(hoje.toISOString().slice(0, 10))
  const [situacao, setSituacao] = useState('')
  const [gerado, setGerado] = useState(false)

  const filtradas = useMemo(() => {
    return licitacoes.filter((l) => {
      const d = new Date(l.created)
      if (de && d < new Date(`${de}T00:00:00`)) return false
      if (ate && d > new Date(`${ate}T23:59:59`)) return false
      if (situacao && l.resultado !== situacao) return false
      return true
    })
  }, [licitacoes, de, ate, situacao])

  const resumo = useMemo(() => {
    const total = filtradas.length
    const venc = filtradas.filter(ehVencedor).length
    const decid = filtradas.filter(temResultado).length
    const disputado = filtradas.reduce((a, l) => a + (Number(l.inicial) || 0), 0)
    const ganho = filtradas.filter(ehVencedor).reduce((a, l) => a + (Number(l.inicial) || 0), 0)
    const rodadas = filtradas.reduce((a, l) => a + (Number(l.rodadas_count) || 0), 0)
    return { total, venc, decid, disputado, ganho, rodadas, taxa: total ? venc / total : 0 }
  }, [filtradas])

  function imprimir() {
    setGerado(true)
    setTimeout(() => window.print(), 120)
  }

  function exportarCsv() {
    const cab = [
      'Data',
      'Certame',
      'Orgao',
      'Plataforma',
      'Valor licitado',
      'Orcamento',
      'Rodadas',
      'Menor lance nosso',
      'Menor concorrente',
      'Desconto',
      'Resultado',
      'Etapa',
      'Prazo',
    ]
    const linhas = filtradas.map((l) =>
      [
        new Date(l.created).toLocaleDateString('pt-BR'),
        (l.certame || '').replace(/;/g, ','),
        (l.orgao || '').replace(/;/g, ','),
        (l.plataforma || '').replace(/;/g, ','),
        csvNum(l.inicial),
        csvNum(l.orcamento),
        String(l.rodadas_count ?? 0),
        csvNum(l.menor_nosso),
        csvNum(l.menor_concorrente),
        csvNum(l.desc_final),
        nomeResultado(l.resultado),
        nomeEtapa(l.etapa),
        (l.prazo || '').replace(/;/g, ','),
      ].join(';'),
    )
    const conteudo = '\ufeff' + [cab.join(';'), ...linhas].join('\r\n')
    const blob = new Blob([conteudo], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `relatorio-licitacoes-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(a)
    a.click()
    setTimeout(() => {
      URL.revokeObjectURL(url)
      a.remove()
    }, 3000)
  }

  const periodo = `${de ? new Date(`${de}T12:00:00`).toLocaleDateString('pt-BR') : 'início'} a ${
    ate ? new Date(`${ate}T12:00:00`).toLocaleDateString('pt-BR') : 'hoje'
  }`

  return (
    <div className="space-y-3">
      {/* estilos de impressão: só o relatório vai para o papel */}
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #relatorio-print, #relatorio-print * { visibility: visible !important; }
          #relatorio-print { position: absolute; left: 0; top: 0; width: 100%; padding: 0; }
          .nao-imprime { display: none !important; }
          @page { margin: 14mm; }
          table { page-break-inside: auto; }
          tr { page-break-inside: avoid; }
        }
      `}</style>

      <Card className="nao-imprime space-y-3 p-4">
        <h2 className="font-semibold">Filtros do relatório</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <Label>De</Label>
            <Input type="date" value={de} onChange={(e) => setDe(e.target.value)} />
          </div>
          <div>
            <Label>Até</Label>
            <Input type="date" value={ate} onChange={(e) => setAte(e.target.value)} />
          </div>
          <div>
            <Label>Situação</Label>
            <select
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={situacao}
              onChange={(e) => setSituacao(e.target.value)}
            >
              <option value="">Todas</option>
              {RESULTADOS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nome}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={imprimir} disabled={!filtradas.length}>
            <Printer className="mr-1 h-4 w-4" />
            Imprimir / Salvar PDF
          </Button>
          <Button variant="outline" onClick={exportarCsv} disabled={!filtradas.length}>
            <Download className="mr-1 h-4 w-4" />
            Exportar dados (CSV)
          </Button>
          <span className="self-center text-xs text-muted-foreground">
            {filtradas.length} licitação(ões) no filtro
          </span>
        </div>
        {!filtradas.length && (
          <p className="text-xs text-amber-700">
            Nenhuma licitação no período. Salve uma licitação na aba Disputa e volte aqui.
          </p>
        )}
      </Card>

      <div id="relatorio-print">
        <div style={{ borderBottom: '3px solid #1860a8', paddingBottom: 10, marginBottom: 18 }}>
          <div
            style={{
              fontSize: 10,
              fontWeight: 800,
              letterSpacing: 1,
              textTransform: 'uppercase',
              color: '#a80018',
            }}
          >
            Construtora Planner Engenharia
          </div>
          <div style={{ fontSize: 20, fontWeight: 800, color: '#1860a8', marginTop: 3 }}>
            Relatório de licitações
          </div>
          <div style={{ fontSize: 10, color: '#5a6478', marginTop: 4 }}>
            Período: {periodo} · emitido em {new Date().toLocaleString('pt-BR')}
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3,1fr)',
            gap: 10,
            marginBottom: 16,
          }}
        >
          {[
            ['Licitações', String(resumo.total)],
            ['Vencidas', String(resumo.venc)],
            ['Taxa de vitória', pctv(resumo.taxa)],
            ['Valor disputado', brl(resumo.disputado)],
            ['Valor ganho', brl(resumo.ganho)],
            ['Rodadas registradas', String(resumo.rodadas)],
          ].map(([k, v]) => (
            <div key={k} style={{ border: '1px solid #d5dbe7', borderRadius: 8, padding: 10 }}>
              <div
                style={{
                  fontSize: 9,
                  textTransform: 'uppercase',
                  color: '#5a6478',
                  letterSpacing: 0.4,
                }}
              >
                {k}
              </div>
              <div style={{ fontSize: 16, fontWeight: 800, color: '#1860a8' }}>{v}</div>
            </div>
          ))}
        </div>

        <h3
          style={{
            fontSize: 12,
            textTransform: 'uppercase',
            color: '#1860a8',
            borderLeft: '4px solid #1860a8',
            paddingLeft: 8,
            margin: '16px 0 8px',
          }}
        >
          Licitações do período
        </h3>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 10 }}>
          <thead>
            <tr style={{ background: '#1860a8', color: '#fff' }}>
              {['Data', 'Certame', 'Órgão', 'Valor', 'Rodadas', 'Resultado', 'Etapa'].map((h) => (
                <th
                  key={h}
                  style={{
                    border: '1px solid #d5dbe7',
                    padding: '5px 7px',
                    textAlign: 'left',
                    fontSize: 9,
                  }}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtradas.map((l) => (
              <tr key={l.id}>
                <td style={{ border: '1px solid #d5dbe7', padding: '5px 7px' }}>
                  {new Date(l.created).toLocaleDateString('pt-BR')}
                </td>
                <td style={{ border: '1px solid #d5dbe7', padding: '5px 7px', fontWeight: 600 }}>
                  {l.certame}
                </td>
                <td style={{ border: '1px solid #d5dbe7', padding: '5px 7px' }}>
                  {l.orgao || '—'}
                </td>
                <td style={{ border: '1px solid #d5dbe7', padding: '5px 7px' }}>
                  {brl(Number(l.inicial))}
                </td>
                <td style={{ border: '1px solid #d5dbe7', padding: '5px 7px' }}>
                  {l.rodadas_count ?? 0}
                </td>
                <td style={{ border: '1px solid #d5dbe7', padding: '5px 7px' }}>
                  {nomeResultado(l.resultado)}
                </td>
                <td style={{ border: '1px solid #d5dbe7', padding: '5px 7px' }}>
                  {nomeEtapa(l.etapa)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div
          style={{
            marginTop: 22,
            paddingTop: 9,
            borderTop: '1px solid #d5dbe7',
            fontSize: 9,
            color: '#5a6478',
          }}
        >
          Documento gerado pelo Simulador de Lances da Construtora Planner Engenharia. Ferramenta de
          apoio: o edital e a plataforma prevalecem sobre qualquer cálculo.
        </div>
      </div>
    </div>
  )
}
