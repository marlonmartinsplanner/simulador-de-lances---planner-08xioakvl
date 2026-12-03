/* ============================================================
   MOTOR DE CÁLCULO — portado 1:1 do original simulador-lances
   (função n2, calcular, escada, leitura de edital por regex)
   ============================================================ */

export function n2(x: number): number {
  return Math.round((x + Number.EPSILON) * 100) / 100;
}

export interface Parametros {
  inicial: number;
  orcamento: number;
  interv: number;
  tipo: "R$" | "%";
  extra: number;
  piso: number;
  objeto: string;
}

export interface ResultadoLance {
  cod: string;
  alerta: string;
  concorrente: number;
  reducao: number | null;
  alvo: number | null;
  sugerido: number | null;
  manter: boolean;
  folga: number | null;
  descConcPct: number | null;
  nossoDescPct: number | null;
  pctOrcamento: number | null;
}

export function calcular(
  p: { inicial: number; orcamento: number; interv: number; tipo: "R$" | "%"; extra: number; piso: number; objeto: string },
  C: number,
  prev: number | null
): ResultadoLance {
  const r: ResultadoLance = {
    cod: "VALIDO", alerta: "", concorrente: C, reducao: null, alvo: null,
    sugerido: null, manter: false, folga: null, descConcPct: null,
    nossoDescPct: null, pctOrcamento: null,
  };

  if (!(C > 0)) {
    r.cod = "VAZIO";
    r.alerta = "Aguardando o lance do concorrente";
    return r;
  }
  if (p.inicial > 0) r.descConcPct = (p.inicial - C) / p.inicial;

  // 1) se já estamos à frente, não se reduz por haver novo registro
  if (prev != null && prev > 0 && C >= prev) {
    r.manter = true;
    r.sugerido = n2(prev);
    r.reducao = n2(C - prev);
    r.cod = "MANTER";
    r.alerta = "Concorrente não baixou — mantém o lance anterior";
    if (p.orcamento > 0) r.pctOrcamento = r.sugerido / p.orcamento;
    return r;
  }

  // 2) redução exigida pelo edital (art. 57, Lei 14.133/2021 — o valor é o do edital)
  const base = p.tipo === "%" ? C * (p.interv / 100) : p.interv;
  const reducao = base + (p.extra || 0);
  r.reducao = n2(reducao);
  const alvo = n2(C - reducao);
  r.alvo = alvo;

  // 3) guardas de validade
  if (reducao <= 0) {
    r.cod = "INVALIDO";
    r.alerta = "INTERVALO MÍNIMO NÃO CONFIGURADO — conferir o edital";
    return r;
  }
  if (alvo <= 0) {
    r.cod = "INVALIDO";
    r.alerta = "O lance do concorrente já está abaixo do que o intervalo permite reduzir";
    return r;
  }

  // 4) piso interno
  if (p.piso > 0 && alvo < p.piso) {
    r.cod = "PISO";
    r.alerta = "LIMITE INTERNO ATINGIDO — não ofertar abaixo do piso sem decisão da Diretoria";
    r.folga = 0;
    r.pctOrcamento = p.orcamento > 0 ? alvo / p.orcamento : null;
    return r;
  }

  r.sugerido = alvo;
  r.folga = p.piso > 0 ? n2(alvo - p.piso) : null;
  r.nossoDescPct = p.inicial > 0 ? (p.inicial - alvo) / p.inicial : null;
  r.pctOrcamento = p.orcamento > 0 ? alvo / p.orcamento : null;

  // 5) alertas legais (somente obras/serviços de engenharia)
  const eng = p.objeto === "Obras/Serviços de Engenharia";
  if (eng && p.orcamento > 0 && alvo < p.orcamento * 0.75) {
    r.cod = "INEX";
    r.alerta = "ABAIXO DE 75% DO ORÇAMENTO — inexequibilidade (art. 59, §4º): exige demonstração";
  } else if (eng && p.orcamento > 0 && alvo < p.orcamento * 0.85) {
    r.cod = "GARANTIA";
    r.alerta = "FAIXA DE GARANTIA ADICIONAL (art. 59, §5º) — abaixo de 85% do orçamento";
  } else {
    r.alerta = "Lance dentro dos limites — ofertar quando a plataforma abrir";
  }
  return r;
}

export interface Degrau {
  n: number;
  valor: number;
  noLimite: boolean;
  piso: boolean;
  pctOrc: number | null;
}

export interface EscadaResult extends Array<Degrau> {
  atingiuLimite?: boolean;
  parouAntesDoLimite?: boolean;
  esgotouDegraus?: boolean;
}

/* Escada de lances: parte do valor informado e desce um degrau por vez
   (intervalo mínimo + redução adicional) ATÉ o limite parametrizado.
   Regra: nunca gera degrau abaixo do limite. */
export function escada(
  p: Parametros,
  partida: number,
  maxDegraus: number,
  limite: number
): EscadaResult {
  const lista: EscadaResult = [];
  if (!(partida > 0) || !(p.interv > 0) && !(p.extra > 0)) return lista;
  let atual = partida;
  for (let i = 1; i <= 5000; i++) {
    const base = p.tipo === "%" ? atual * (p.interv / 100) : p.interv;
    let passo = base + (p.extra || 0);
    if (passo <= 0) break;
    let prox = n2(atual - passo);
    if (prox < 0) prox = 0;
    const noLimite = limite > 0 && prox <= limite;
    if (limite > 0 && prox < limite) {
      if (atual - limite >= passo * 0.5) {
        // o degrau cruzaria o limite: pousa exatamente nele
        prox = n2(limite);
      } else {
        break;
      }
    }
    const e: Degrau = {
      n: i,
      valor: prox,
      noLimite: noLimite && prox === limite,
      piso: limite > 0 && prox < limite,
      pctOrc: p.orcamento > 0 ? prox / p.orcamento : null,
    };
    lista.push(e);
    atual = prox;
    if (maxDegraus > 0 && i >= maxDegraus) {
      lista.esgotouDegraus = true;
      break;
    }
    if (limite > 0 && atual <= limite) {
      lista.atingiuLimite = true;
      break;
    }
  }
  return lista;
}

/* ---------- leitura do edital ---------- */
export interface Achado {
  valor?: number | null;
  tipo?: "R$" | "%";
  unidade?: string;
  evid?: string;
  confianca?: "alta" | "média" | "baixa";
}

export function norm(t: unknown): string {
  return String(t || "")
    .replace(/\u00a0/g, " ")
    .replace(/\u2013|\u2014/g, "-")
    .replace(/[ \t]+/g, " ")
    .replace(/\r/g, "");
}

export function brlNum(txt: string): number {
  const m = /(\d{1,3}(?:[.\s]\d{3})*,\d{2}|\d+,\d{2}|\d+)/.exec(String(txt));
  if (!m) return 0;
  let s = m[1].replace(/\s/g, "").replace(/\./g, "");
  s = s.replace(",", ".");
  const v = parseFloat(s);
  return isNaN(v) ? 0 : v;
}

const MONEY = /R\$\s*(\d{1,3}(?:[.\s]\d{3})*,\d{2}|\d+,\d{2})/g;

export function valorEstimado(t: string): Achado | null {
  const fontes: Array<[RegExp, number, string]> = [
    [/valor\s+(?:total\s+)?global\s+estimado/i, 10, "valor global estimado"],
    [/valor\s+(?:total\s+)?estimado/i, 9, "valor estimado"],
    [/valor\s+global\s+de\s+refer[êe]ncia/i, 9, "valor global de referência"],
    [/valor\s+estimado\s+da\s+contrata[çc][ãa]o/i, 9, "valor estimado da contratação"],
    [/valor\s+de\s+refer[êe]ncia/i, 8, "valor de referência"],
    [/or[çc]amento\s+estimado/i, 7, "orçamento estimado"],
    [/valor\s+total\s+(?:do\s+objeto|da\s+contrata[çc][ãa]o)/i, 7, "valor total"],
    [/pre[çc]o\s+(?:total\s+)?estimado/i, 7, "preço estimado"],
  ];
  const achados: Array<Achado & { peso: number; fonte: string }> = [];
  for (const [re, peso, fonte] of fontes) {
    const m = re.exec(t);
    if (!m) continue;
    const janela = t.substr(m.index, 320);
    const mm = MONEY.exec(janela) || /\d{1,3}(?:[.\s]\d{3})*,\d{2}/.exec(janela);
    if (mm) {
      const v = brlNum(mm[0]);
      if (v > 0) {
        achados.push({ valor: v, peso, fonte, evid: janela.substr(0, 260).trim(), confianca: peso >= 9 ? "alta" : "média" });
      }
    }
  }
  if (!achados.length) return null;
  achados.sort((a, b) => b.peso - a.peso);
  const top = achados[0];
  return { valor: top.valor, unidade: top.fonte, evid: top.evid, confianca: top.confianca, tipo: "R$" };
}

export function intervalo(t: string): (Achado & { semvalor?: boolean }) | null {
  // remove dígitos colados logo depois da palavra (nota de rodapé de PDF)
  const base = t
    .replace(/(intervalo)\d{1,2}(?=\s)/gi, "$1")
    .replace(/(lances?)\d{1,2}(?=\s)/gi, "$1");

  const janelas: Array<{ trecho: string; index: number }> = [];
  const re = /intervalo/gi;
  let mm: RegExpExecArray | null;
  while ((mm = re.exec(base)) !== null) {
    janelas.push({ trecho: base.substr(mm.index, 340), index: mm.index });
  }
  if (!janelas.length) return null;

  for (const w of janelas) {
    // a0) âncora forte: "será de X" / "no mínimo, X" / "mínimo de X"
    const ancora = /(?:ser[aá]?\s*(?:de)?|no\s+m[ií]nimo,?\s*(?:de)?|m[ií]nimo\s+de)\s*:?\s*(R\$\s*)?(\d{1,3}(?:[.\s]\d{3})*,\d{2}|\d+(?:[.,]\d+)?)/i.exec(w.trecho);
    if (ancora) {
      const raw = ancora[2];
      const pctLike = /%|percentual|ponto/i.test(w.trecho);
      if (pctLike && !/^R\$/i.test(ancora[1] || "")) {
        const vp = brlNum(raw.replace(".", ","));
        if (vp > 0 && vp <= 100) {
          return { valor: vp, tipo: "%", unidade: "% (por extenso)", evid: w.trecho.substr(0, 260).trim(), confianca: "alta" };
        }
      }
      const v = brlNum(raw);
      if (v > 0) {
        return { valor: v, tipo: "R$", unidade: ancora[1] ? "R$" : "R$ (implícito)", evid: w.trecho.substr(0, 260).trim(), confianca: "alta" };
      }
    }
    // a) valor em reais — primeiro R$ da frase do intervalo
    const mr = /R\$\s*(\d{1,3}(?:[.\s]\d{3})*,\d{2}|\d+,\d{2}|\d+)/.exec(w.trecho);
    if (mr) {
      const v = brlNum(mr[1]);
      if (v > 0) {
        return { valor: v, tipo: "R$", unidade: "R$", evid: w.trecho.substr(0, 260).trim(), confianca: "alta" };
      }
    }
    // b) percentual com símbolo
    const mp = /(\d{1,3}(?:[.\s]\d{3})*,\d{2}|\d+(?:[,.]\d+)?)\s*%/.exec(w.trecho);
    if (mp) {
      const vp = brlNum(mp[1].replace("%", ""));
      if (vp > 0) {
        return { valor: vp, tipo: "%", unidade: "%", evid: w.trecho.substr(0, 260).trim(), confianca: "alta" };
      }
    }
    // c) percentual por extenso: "0,1 (um décimo) de ponto percentual"
    let me = /(\d+(?:,\d+)?)\s*\([^)]{2,28}\)\s*(?:de\s+)?(?:ponto|por cento)\s*percentual/i.exec(w.trecho);
    if (!me) me = /(\d+(?:,\d+)?)\s*\(?\s*(?:de\s+)?ponto\s*percentual/i.exec(w.trecho);
    if (me) {
      const vp = brlNum(me[1].replace(".", ","));
      if (vp > 0) {
        return { valor: vp, tipo: "%", unidade: "% (por extenso)", evid: w.trecho.substr(0, 260).trim(), confianca: "média" };
      }
    }
    // d) fração em palavras: "um décimo de ponto percentual"
    if (/um d[eé]cimo/i.test(w.trecho)) {
      return { valor: 0.1, tipo: "%", unidade: "% (um décimo)", evid: w.trecho.substr(0, 260).trim(), confianca: "média" };
    }
  }

  // 3) o edital pode remeter o intervalo ao sistema, sem fixar valor
  const jsistema = janelas[0] ? janelas[0].trecho : "";
  if (/sistema eletr[oô]nico|divulgada? previamente|configurad[oa] no sistema|definid[oa] pelo sistema/i.test(jsistema)) {
    return { valor: null, semvalor: true, evid: jsistema.substr(0, 260).trim(), confianca: "média" };
  }

  // 4) último recurso: primeiro número da janela, confiança baixa
  const u = janelas[0].trecho;
  const mu = /(\d{1,3}(?:[.\s]\d{3})*,\d{2}|\d+(?:,\d+)?)/.exec(u);
  if (mu) {
    const v = brlNum(mu[1]);
    if (v > 0) {
      return { valor: v, tipo: "R$", unidade: "R$ (inferido)", evid: u.substr(0, 260).trim(), confianca: "baixa" };
    }
  }
  return null;
}

export function modo(t: string): Achado | null {
  const m = /modo\s+de\s+disputa[^.]{0,160}?(aberto\s+e\s+fechado|fechado\s+e\s+aberto|aberto|fechado)/i.exec(t);
  if (!m) return null;
  const v = m[1].toLowerCase().replace(/\s+/g, " ");
  return { valor: v, evid: t.substr(m.index, 200).trim(), confianca: "alta" };
}

export function criterio(t: string): Achado | null {
  const m = /(menor\s+pre[çc]o\s+global|menor\s+pre[çc]o\s+por\s+lote|menor\s+pre[çc]o|maior\s+desconto)/i.exec(t);
  if (!m) return null;
  const v = m[1].toLowerCase();
  return { valor: v, evid: t.substr(m.index, 200).trim(), confianca: "alta" };
}

export function objeto(t: string): Achado | null {
  const re = /objeto\s+(?:da\s+presente\s+licita[çc][ãa]o|deste\s+edital|do\s+presente\s+(?:certame|procedimento)|da\s+contrata[çc][ãa]o)\s*(?:[ée])?\s*:?\s*([^.\n]{20,300})/i;
  const m = re.exec(t);
  if (!m) return null;
  const eng = /obra|servi[çc]o(?:s)?\s+de\s+engenharia|constru[çc][ãa]o|recupera[çc][ãa]o/p.i.test(m[1]);
  return { valor: m[1].trim(), evid: t.substr(m.index, 300).trim(), confianca: "média", tipo: eng ? "eng" : undefined } as Achado;
}

export function certame(t: string): { valor?: string; evid?: string; confianca?: "alta" | "média" | "baixa"; orgao?: string; sessao?: string; plataforma?: string; eng?: boolean } | null {
  const out: Record<string, unknown> = {};
  const m = /(concorr[êe]ncia|preg[ãa]o|tomada\s+de\s+pre[çc]os|dispensa|inexigibilidade)[^\n]{0,50}?n[ºo°.]*\s*([\d]{1,4}\s*[\/\-]\s*\d{2,4})/i.exec(t);
  if (m) {
    out.certame = m[1].replace(/\s+/g, " ").replace(/^(\w)/, (c) => c.toUpperCase()) + " nº " + m[2].replace(/\s+/g, "");
    out.confianca = "alta";
  }
  const mo = /(?:[óo]rg[ãa]o|entidade)\s+(?:licitante|gerenciador|contratante)?\s*:?\s*([^.\n]{6,120})/i.exec(t);
  if (mo) out.orgao = mo[1].trim().replace(/\s+/g, " ");
  const ms = /(?:data|hora\s+e\s+data|abertura\s+da\s+sess[ãa]o\s+p[úu]blica)[^.\n]{0,60}?(\d{2}\/\d{2}\/\d{4})/i.exec(t);
  if (ms) out.sessao = ms[1];
  const mp = /(?:comprasnet|portal\s+(?:de\s+compras\s+)?p[úu]blic[oa]|bnc|licita[çc][õo]es-e|preg[ãa]o\s+online)/i.exec(t);
  if (mp) out.plataforma = mp[1].toUpperCase();
  out.eng = /obras?\s+e?\s*servi[çc]os?\s+de\s+engenharia/i.test(t);
  if (!out.certame && !out.orgao) return null;
  return out as { certame?: string; orgao?: string; sessao?: string; plataforma?: string; confianca?: "alta" | "média" | "baixa"; eng?: boolean };
}

export function analisar(texto: string) {
  const t = norm(texto).replace(/\n{2,}/g, "\n");
  return { valor: valorEstimado(t), intervalo: intervalo(t), modo: modo(t), criterio: criterio(t), objeto: objeto(t), meta: certame(t) };
}
