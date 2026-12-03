/**
 * Motor de cálculo do Simulador de Lances.
 * Reaproveitado do aplicativo HTML já validado: mesma regra de piso, mesmo
 * bloqueio de lance negativo, mesmo "manter quando já estamos à frente".
 * Funções puras — não tocam no banco nem na tela.
 */

export type TipoIntervalo = 'R$' | '%'

export interface Parametros {
  inicial: number
  orcamento: number
  interv: number
  tipo: TipoIntervalo
  extra: number
  piso: number
  objeto: string
}

export interface ResultadoLance {
  concorrente: number
  sugerido: number | null
  reducao: number | null
  alerta: string
  cod: string
  manter: boolean
  descConcPct: number | null
  nossoDescPct: number | null
  folga: number | null
  pctOrcamento: number | null
}

export interface Degrau {
  n: number
  valor: number
  pctOrc: number | null
  noLimite: boolean
  piso: boolean
}

export interface Escada extends Array<Degrau> {
  atingiuLimite: boolean
  parouAntesDoLimite: boolean
  esgotouDegraus: boolean
  limite: number
}

export function n2(x: number): number {
  return Math.round((x + Number.EPSILON) * 100) / 100
}

/**
 * Calcula o nosso lance a partir do lance do concorrente.
 * prev = nosso lance anterior (última rodada), ou null.
 */
export function calcular(p: Parametros, C: number, prev: number | null): ResultadoLance {
  const r: ResultadoLance = {
    concorrente: C,
    sugerido: null,
    reducao: null,
    alerta: '',
    cod: '',
    manter: false,
    descConcPct: null,
    nossoDescPct: null,
    folga: null,
    pctOrcamento: null,
  }

  if (!(C > 0)) {
    r.cod = 'VAZIO'
    r.alerta = 'Aguardando o lance do concorrente'
    return r
  }

  if (p.inicial > 0) r.descConcPct = (p.inicial - C) / p.inicial

  // 1) se já estamos à frente, não se reduz por haver novo registro
  if (prev != null && prev > 0 && C >= prev) {
    r.manter = true
    r.sugerido = n2(prev)
    r.reducao = n2(C - prev)
    r.cod = 'MANTER'
    r.alerta = 'MANTER — JÁ ESTAMOS À FRENTE'
    r.nossoDescPct = p.inicial > 0 ? (p.inicial - prev) / p.inicial : null
    r.folga = p.piso > 0 ? n2(prev - p.piso) : null
    r.pctOrcamento = p.orcamento > 0 ? prev / p.orcamento : null
    return r
  }

  // 2) redução exigida pelo edital
  const base = p.tipo === '%' ? C * (p.interv / 100) : p.interv
  const reducao = base + (p.extra || 0)
  r.reducao = n2(reducao)
  const alvo = n2(C - reducao)

  // 3) guardas de validade
  if (reducao <= 0) {
    r.cod = 'INVALIDO'
    r.alerta = 'INTERVALO MÍNIMO NÃO CONFIGURADO — conferir o edital'
    return r
  }
  if (alvo <= 0) {
    r.cod = 'INVALIDO'
    r.alerta = 'REDUÇÃO MAIOR QUE O LANCE OFERTADO — lance inválido'
    return r
  }
  if (alvo >= C) {
    r.cod = 'INVALIDO'
    r.alerta = 'LANCE NÃO SUPERA O CONCORRENTE — lance inválido'
    return r
  }

  // 4) piso interno
  if (p.piso > 0 && alvo < p.piso) {
    r.cod = 'PISO'
    r.alerta = 'LIMITE INTERNO ATINGIDO — não ofertar abaixo do piso sem decisão da Diretoria'
    r.folga = 0
    r.pctOrcamento = p.orcamento > 0 ? C / p.orcamento : null
    return r
  }

  r.sugerido = alvo
  r.folga = p.piso > 0 ? n2(alvo - p.piso) : null
  r.nossoDescPct = p.inicial > 0 ? (p.inicial - alvo) / p.inicial : null
  r.pctOrcamento = p.orcamento > 0 ? alvo / p.orcamento : null

  // 5) alertas legais (somente obras/serviços de engenharia)
  const eng = p.objeto === 'Obras/Serviços de Engenharia'
  if (eng && p.orcamento > 0 && alvo < p.orcamento * 0.75) {
    r.cod = 'INEX'
    r.alerta = 'ABAIXO DE 75% — presunção de inexequibilidade (art. 59, §4º)'
  } else if (eng && p.orcamento > 0 && alvo < p.orcamento * 0.85) {
    r.cod = 'GARANTIA'
    r.alerta = 'FAIXA DE GARANTIA ADICIONAL (art. 59, §5º)'
  } else {
    r.cod = 'VALIDO'
    r.alerta = 'LANCE VÁLIDO'
  }
  return r
}

/**
 * Escada de lances: do valor de partida até o limite, um degrau por vez.
 * Nunca gera degrau abaixo do limite. Intervalo zero em R$ não anda.
 */
export function escada(
  p: Parametros,
  partida: number,
  degraus: number,
  limite: number | null,
): Escada {
  const out = [] as unknown as Escada
  let v = partida
  const lim = limite != null && limite > 0 ? limite : p.piso > 0 ? p.piso : 0
  if (!(v > 0)) return out
  if (lim > 0 && v <= lim) return out
  const passo = p.tipo === '%' ? null : (p.interv || 0) + (p.extra || 0)
  if (passo !== null && passo <= 0) return out

  const maxDeg = degraus && degraus > 0 ? Math.min(degraus, 500) : 500
  let atingiu = false
  let parouAntes = false
  let esgotou = false

  for (let i = 0; i < maxDeg; i++) {
    const base = p.tipo === '%' ? v * ((p.interv || 0) / 100) : p.interv || 0
    const prox = n2(v - base - (p.extra || 0))
    if (prox <= 0) break
    if (lim > 0 && prox < lim) {
      parouAntes = true
      break
    }
    v = prox
    out.push({
      n: i + 1,
      valor: v,
      pctOrc: p.orcamento > 0 ? v / p.orcamento : null,
      noLimite: lim > 0 && Math.abs(v - lim) < 0.005,
      piso: p.piso > 0 && v < p.piso,
    })
    if (lim > 0 && Math.abs(v - lim) < 0.005) {
      atingiu = true
      break
    }
    if (i === maxDeg - 1) esgotou = true
  }
  out.atingiuLimite = atingiu
  out.parouAntesDoLimite = parouAntes
  out.esgotouDegraus = esgotou
  out.limite = lim
  return out
}

/* ---------- leitura do edital ---------- */

export function norm(t: string): string {
  return String(t || '')
    .replace(/\u00a0/g, ' ')
    .replace(/\u2013|\u2014/g, '-')
    .replace(/[ \t]+/g, ' ')
    .replace(/\r/g, '')
}

export function brlNum(s: string): number {
  return parseFloat(String(s).replace(/[.\s]/g, '').replace(',', '.'))
}

const MONEY = /R\$\s*(\d{1,3}(?:[.\s]\d{3})*,\d{2}|\d+,\d{2})/g

export interface Achado {
  valor: number
  score?: number
  rotulo?: string
  evid?: string
  confianca?: string
  tipo?: TipoIntervalo
  unidade?: string
  semvalor?: boolean
  texto?: string
}

export function valorEstimado(t: string): Achado | null {
  const fontes: Array<[RegExp, number, string]> = [
    [/valor\s+(?:total\s+)?global\s+estimado/i, 10, 'valor global estimado'],
    [/valor\s+(?:total\s+)?estimado/i, 9, 'valor estimado'],
    [/(?:valor|pre[çc]o)\s+m[áa]ximo/i, 7, 'valor máximo'],
    [/or[çc]amento\s+estimado/i, 8, 'orçamento estimado'],
    [/valor\s+de\s+refer[êe]ncia/i, 7, 'valor de referência'],
  ]
  const achados: Achado[] = []
  for (const [padrao, score, rotulo] of fontes) {
    const re = new RegExp(padrao.source, 'gi')
    let m: RegExpExecArray | null
    while ((m = re.exec(t)) !== null) {
      const trecho = t.substr(m.index, 320)
      const mv = MONEY.exec(trecho)
      MONEY.lastIndex = 0
      if (mv) {
        achados.push({
          valor: brlNum(mv[1]),
          score,
          rotulo,
          evid: trecho.substr(0, 200).trim(),
        })
      }
      if (achados.length > 60) break
    }
  }
  if (!achados.length) return null
  achados.sort((a, b) => (b.score || 0) - (a.score || 0) || b.valor - a.valor)
  const top = achados[0]
  const distintos: Record<number, 1> = {}
  achados.forEach((a) => {
    if (a.score === top.score) distintos[a.valor] = 1
  })
  top.confianca = Object.keys(distintos).length === 1 ? 'alta' : 'média'
  return top
}

export function intervalo(t: string): Achado | null {
  const base = t
    .replace(/(intervalo)\d{1,2}(?=\s)/gi, '$1')
    .replace(/(lances?)\d{1,2}(?=\s)/gi, '$1')

  const janelas: string[] = []
  const re = /intervalo/gi
  let mm: RegExpExecArray | null
  while ((mm = re.exec(base)) !== null) {
    const jan = base.substr(mm.index, 560)
    if (!/lance|disputa|oferta|cobrir a melhor/i.test(jan.substr(0, 520))) continue
    if (/microempresa|pequeno porte|classifica|desempate|habilita/i.test(jan.substr(0, 300)))
      continue
    janelas.push(jan)
  }
  if (!janelas.length) return null

  for (const w of janelas) {
    // âncora forte: "será de X" / "mínimo de X"
    const ancora =
      /(?:ser[aá]?\s*(?:de)?|no\s+m[ií]nimo,?\s*(?:de)?|m[ií]nimo\s+de)\s*:?\s*(R\$\s*)?(\d{1,3}(?:[.\s]\d{3})*,\d{2}|\d+(?:[,.]\d+)?)\s*(%|por cento|ponto percentual|pontos percentuais|\()?/i.exec(
        w,
      )
    if (ancora) {
      const num = ancora[2]
      const temReais = !!ancora[1] || /R\$/.test(w.substr(0, ancora.index + ancora[0].length))
      const temPct = !!(ancora[3] && /%|por cento|ponto/i.test(ancora[3]))
      const vv = brlNum(num)
      if (vv > 0) {
        if (temPct) {
          return {
            valor: vv,
            tipo: '%',
            unidade: '% (por extenso)',
            evid: w.substr(0, 260).trim(),
            confianca: 'alta',
          }
        }
        if (temReais) {
          return {
            valor: vv,
            tipo: 'R$',
            unidade: 'R$',
            evid: w.substr(0, 260).trim(),
            confianca: 'alta',
          }
        }
      }
    }

    const mr = /R\$\s*(\d{1,3}(?:[.\s]\d{3})*,\d{2}|\d+,\d{2}|\d+)/.exec(w)
    if (mr) {
      const v = brlNum(mr[1])
      if (v > 0) {
        return {
          valor: v,
          tipo: 'R$',
          unidade: 'R$',
          evid: w.substr(0, 260).trim(),
          confianca: 'alta',
        }
      }
    }

    const mp = /(\d{1,3}(?:[.\s]\d{3})*,\d{2}|\d+(?:[,.]\d+)?)\s*%/.exec(w)
    if (mp) {
      const vp = brlNum(mp[1].replace('%', ''))
      if (vp > 0) {
        return {
          valor: vp,
          tipo: '%',
          unidade: '%',
          evid: w.substr(0, 260).trim(),
          confianca: 'alta',
        }
      }
    }

    let me = /(\d+(?:,\d+)?)\s*\([^)]{2,28}\)\s*(?:de\s+)?(?:ponto|por cento)\s*percentual/i.exec(w)
    if (!me) me = /(\d+(?:,\d+)?)\s*(?:por cento|ponto percentual|pontos percentuais)/i.exec(w)
    if (me) {
      const ve = brlNum(me[1])
      if (ve > 0) {
        return {
          valor: ve,
          tipo: '%',
          unidade: '% (por extenso)',
          evid: w.substr(0, 260).trim(),
          confianca: 'alta',
        }
      }
    }

    if (/um d[eé]cimo/i.test(w)) {
      return {
        valor: 0.1,
        tipo: '%',
        unidade: '% (um décimo)',
        evid: w.substr(0, 260).trim(),
        confianca: 'média',
      }
    }
    if (/ponto decimal/i.test(w)) {
      return {
        valor: 0.01,
        tipo: 'R$',
        unidade: '0,01 (1 casa decimal)',
        evid: w.substr(0, 260).trim(),
        confianca: 'média',
      }
    }
    if (/meio por cento|meio ponto percentual/i.test(w)) {
      return {
        valor: 0.5,
        tipo: '%',
        unidade: '% (meio por cento)',
        evid: w.substr(0, 260).trim(),
        confianca: 'média',
      }
    }
  }

  const jsistema = janelas[0]
  if (
    /sistema eletr[oô]nico|divulgada? previamente|configura[çc][ãa]o objetiva|plataforma/i.test(
      jsistema,
    )
  ) {
    return {
      valor: 0,
      tipo: 'R$',
      unidade: 'definido no sistema',
      evid: jsistema.substr(0, 260).trim(),
      confianca: 'baixa',
      semvalor: true,
    }
  }

  const mu = /(\d{1,3}(?:[.\s]\d{3})*,\d{2}|\d+(?:,\d+)?)/.exec(janelas[0])
  if (mu) {
    return {
      valor: brlNum(mu[1]),
      tipo: 'R$',
      unidade: '(sem unidade explícita)',
      evid: janelas[0].substr(0, 260).trim(),
      confianca: 'baixa',
    }
  }
  return null
}

export function modo(t: string): Achado | null {
  const m =
    /modo\s+de\s+disputa[^.]{0,160}?(aberto\s+e\s+fechado|fechado\s+e\s+aberto|aberto|fechado)/i.exec(
      t,
    )
  if (!m) return null
  let v = m[1].toLowerCase().replace(/\s+/g, ' ')
  v = v.charAt(0).toUpperCase() + v.slice(1)
  return {
    valor: 0,
    texto: v,
    evid: m[0].substr(0, 220).trim(),
    confianca: /e fechado|e aberto/i.test(v) ? 'alta' : 'média',
  }
}

export function criterio(t: string): Achado | null {
  const m =
    /(menor\s+pre[çc]o\s+global|menor\s+pre[çc]o\s+por\s+lote|menor\s+pre[çc]o|maior\s+desconto)/i.exec(
      t,
    )
  if (!m) return null
  const v = m[1].toLowerCase()
  const val = /global/.test(v) || !/desconto/.test(v) ? 'Menor preço' : 'Maior desconto'
  return { valor: 0, texto: val, evid: m[0].substr(0, 180).trim(), confianca: 'alta' }
}

export function objeto(t: string): Achado | null {
  const re =
    /objeto\s+(?:da\s+presente\s+licita[çc][ãa]o|deste\s+edital|do\s+presente\s+(?:certame|procedimento)|da\s+contrata[çc][ãa]o)\s*(?:[ée])?\s*:?\s*([^.]{25,400})/i
  const m = re.exec(t)
  if (!m) return null
  return {
    valor: 0,
    texto: m[1].replace(/\s+/g, ' ').trim(),
    evid: m[0].substr(0, 240).trim(),
    confianca: 'média',
  }
}

export interface MetaEdital {
  certame?: string
  processo?: string
  orgao?: string
  sessao?: string
  plataforma?: string
  srp?: boolean
  consorcioVedado?: boolean
  garantiaPct?: string
  eng?: boolean
}

export function certame(t: string): MetaEdital {
  const out: MetaEdital = {}
  const m =
    /(concorr[êe]ncia|preg[ãa]o|tomada\s+de\s+pre[çc]os|dispensa|inexigibilidade)[^\n]{0,50}?n[ºo°.]*\s*([\d]{1,4}\s*[/\-]\s*\d{2,4})/i.exec(
      t,
    )
  if (m)
    out.certame =
      m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase() + ' nº ' + m[2].replace(/\s/g, '')
  const mp = /processo[^\n]{0,40}?n[ºo°.]*\s*([\d]{1,6}\s*[/\-]\s*\d{2,4})/i.exec(t)
  if (mp) out.processo = mp[1].replace(/\s/g, '')
  const mo =
    /(munic[íi]pio\s+de\s+[A-ZÀ-Ú][A-Za-zÀ-ÿ' ]{2,40}|prefeitura\s+municipal\s+de\s+[A-ZÀ-Ú][A-Za-zÀ-ÿ' ]{2,40}|c[âa]mara\s+municipal\s+de\s+[A-ZÀ-Ú][A-Za-zÀ-ÿ' ]{2,40})/i.exec(
      t,
    )
  if (mo) out.orgao = mo[1].replace(/\s+/g, ' ').trim()
  const ms =
    /(?:abertura|sess[ãa]o)[^.\n]{0,90}?(\d{2}\/\d{2}\/\d{4})(?:[^.\n]{0,50}?(\d{1,2})\s*(?::|h)\s*(\d{2}))?/i.exec(
      t,
    )
  if (ms) out.sessao = ms[1] + (ms[2] ? ` às ${ms[2].padStart(2, '0')}h${ms[3]}` : '')
  const plat =
    /(licitar\s+digital|compras\.gov\.br|amm\s*licita|portal\s+de\s+compras\s+p[úu]blicas|bbmnet|bnc|sh3|portal\s+de\s+compras\s+mg|e&l)/i.exec(
      t,
    )
  if (plat) out.plataforma = plat[1].replace(/\s+/g, ' ')
  out.srp = /registro\s+de\s+pre[çc]os/i.test(t)
  out.consorcioVedado =
    /vedada\s+a\s+participa[çc][ãa]o\s+de\s+empresas\s+(?:reunidas\s+)?em\s+cons[óo]rcio|cons[óo]rcio[^.\n]{0,60}vedad/i.test(
      t,
    )
  const gi = /garantia\s+de\s+proposta[^.]{0,220}?(\d{1,2}(?:,\d{1,2})?)\s*%/i.exec(t)
  if (gi) out.garantiaPct = gi[1]
  out.eng = /obra|engenharia|constru[çc][ãa]o|pavimenta|edifica[çc]|saneamento|drenagem/i.test(
    t.slice(0, 6000),
  )
  return out
}

export function analisar(texto: string) {
  const t = norm(texto).replace(/\n{2,}/g, '\n')
  return {
    valor: valorEstimado(t),
    intervalo: intervalo(t),
    modo: modo(t),
    criterio: criterio(t),
    objeto: objeto(t),
    meta: certame(t),
  }
}
