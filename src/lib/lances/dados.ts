import pb from '@/lib/pocketbase/client'
import type { Parametros, TipoIntervalo } from './engine'

/* =====================================================================
   Camada de dados do Simulador de Lances.
   Aqui está a diferença central em relação ao arquivo HTML: o dado vive
   no banco (PocketBase / Skip Cloud), com login, não no navegador de
   quem abriu o arquivo. Fechar o navegador, trocar de computador ou
   limpar o cache não apaga mais nada.
   ===================================================================== */

export type Etapa =
  | 'SESSAO'
  | 'HABILITACAO'
  | 'RECURSO'
  | 'CONTRARRAZOES'
  | 'HOMOLOGACAO'
  | 'CONTRATO'
  | 'PERDIDA'

export type Resultado =
  | 'EM_ANDAMENTO'
  | 'VENCEDOR'
  | 'EM_RECURSO'
  | 'CONTRARRAZOES'
  | 'PERDIDA_RECURSO'
  | 'PERDIDA_HABILITACAO'

export interface Licitacao {
  id: string
  certame: string
  orgao: string
  plataforma: string
  sessao: string
  data_sessao: string
  inicial: number
  orcamento: number
  intervalo: number
  tipo_intervalo: TipoIntervalo
  extra: number
  piso: number
  objeto: string
  criterio: string
  modo: string
  resultado: Resultado
  etapa: Etapa
  prazo: string
  prazo_obs: string
  rodadas_count: number
  travadas: number
  menor_nosso: number
  menor_concorrente: number
  desc_final: number
  valor_fechado: number
  arquivada_em: string
  created: string
  updated: string
}

export interface Rodada {
  id: string
  licitacao_id: string
  numero: number
  concorrente: number
  valor_obra: number
  nosso_lance: number
  reducao: number
  desc_concorrente: number
  nosso_desconto: number
  folga_piso: number
  codigo: string
  alerta: string
}

export interface ParametrosSalvos {
  id?: string
  meta_contratos: number
  meta_taxa: number
  responsavel: string
  realizado_mensal: Record<string, number>
  cronometros: Array<{ id: string; nome: string; min: number; seg: number; aviso: number }>
  cronometro_som: boolean
  checks: Record<string, boolean>
}

export const ETAPAS: Array<{ id: Etapa; nome: string; dias: number; dica: string }> = [
  {
    id: 'SESSAO',
    nome: 'Sessão disputada',
    dias: 1,
    dica: 'Confirmar o resultado na plataforma e arquivar a licitação.',
  },
  {
    id: 'HABILITACAO',
    nome: 'Habilitação',
    dias: 3,
    dica: 'Enviar/atualizar documentos e conferir validade das certidões.',
  },
  {
    id: 'RECURSO',
    nome: 'Prazo de recurso',
    dias: 3,
    dica: 'Verificar intenção de recurso dos concorrentes.',
  },
  {
    id: 'CONTRARRAZOES',
    nome: 'Contrarrazões',
    dias: 3,
    dica: 'Responder recurso dentro do prazo.',
  },
  {
    id: 'HOMOLOGACAO',
    nome: 'Homologação',
    dias: 10,
    dica: 'Acompanhar publicação do extrato e convocação.',
  },
  {
    id: 'CONTRATO',
    nome: 'Contrato assinado',
    dias: 30,
    dica: 'Conferir garantia, cronograma e ordem de serviço.',
  },
  {
    id: 'PERDIDA',
    nome: 'Encerrada sem contrato',
    dias: 0,
    dica: 'Registrar o motivo para o histórico.',
  },
]

export const RESULTADOS: Array<{ id: Resultado; nome: string }> = [
  { id: 'EM_ANDAMENTO', nome: 'Em andamento' },
  { id: 'VENCEDOR', nome: 'Vencedor' },
  { id: 'EM_RECURSO', nome: 'Em recurso' },
  { id: 'CONTRARRAZOES', nome: 'Contrarrazões' },
  { id: 'PERDIDA_RECURSO', nome: 'Perdida por recurso' },
  { id: 'PERDIDA_HABILITACAO', nome: 'Perdida por habilitação' },
]

export function nomeEtapa(id: string): string {
  return ETAPAS.find((e) => e.id === id)?.nome ?? '—'
}
export function nomeResultado(id: string): string {
  return RESULTADOS.find((r) => r.id === id)?.nome ?? '—'
}
export function ehVencedor(l: { resultado?: string }): boolean {
  return l?.resultado === 'VENCEDOR'
}
export function temResultado(l: { resultado?: string }): boolean {
  return !!l?.resultado && l.resultado !== 'EM_ANDAMENTO'
}

/* ---------- licitações ---------- */

export async function listarLicitacoes(): Promise<Licitacao[]> {
  const userId = pb.authStore.model?.id
  if (!userId) return []
  const regs = await pb
    .collection('licitacoes')
    .getFullList({ filter: `user_id = "${userId}"`, sort: '-created' })
  return regs as unknown as Licitacao[]
}

export async function criarLicitacao(
  dados: Partial<Licitacao> & { certame: string },
): Promise<Licitacao> {
  const userId = pb.authStore.model?.id
  if (!userId) throw new Error('É preciso estar logado para salvar a licitação.')
  const reg = await pb.collection('licitacoes').create({
    user_id: userId,
    resultado: 'EM_ANDAMENTO',
    etapa: 'SESSAO',
    tipo_intervalo: 'R$',
    objeto: 'Obras/Serviços de Engenharia',
    criterio: 'Menor preço',
    modo: 'Aberto',
    ...dados,
  })
  return reg as unknown as Licitacao
}

export async function atualizarLicitacao(id: string, dados: Partial<Licitacao>) {
  const reg = await pb.collection('licitacoes').update(id, dados)
  return reg as unknown as Licitacao
}

export async function excluirLicitacao(id: string) {
  await pb.collection('licitacoes').delete(id)
}

/* ---------- rodadas ---------- */

export async function listarRodadas(licitacaoId: string): Promise<Rodada[]> {
  const regs = await pb
    .collection('rodadas')
    .getFullList({ filter: `licitacao_id = "${licitacaoId}"`, sort: 'numero' })
  return regs as unknown as Rodada[]
}

export async function salvarRodada(
  licitacaoId: string,
  numero: number,
  dados: Partial<Rodada>,
): Promise<Rodada> {
  const reg = await pb.collection('rodadas').create({
    licitacao_id: licitacaoId,
    numero,
    ...dados,
  })
  return reg as unknown as Rodada
}

export async function excluirRodada(id: string) {
  await pb.collection('rodadas').delete(id)
}

/* ---------- parâmetros do usuário ---------- */

const PADRAO: ParametrosSalvos = {
  meta_contratos: 0,
  meta_taxa: 1,
  responsavel: 'LICITAÇÃO',
  realizado_mensal: {},
  cronometros: [
    { id: 'c2', nome: '2 minutos', min: 2, seg: 0, aviso: 15 },
    { id: 'c10', nome: '10 minutos', min: 10, seg: 0, aviso: 15 },
  ],
  cronometro_som: true,
  checks: {},
}

function lerJson<T>(valor: unknown, padrao: T): T {
  if (valor == null) return padrao
  if (typeof valor === 'string') {
    try {
      return JSON.parse(valor) as T
    } catch {
      return padrao
    }
  }
  return valor as T
}

export async function carregarParametros(): Promise<ParametrosSalvos> {
  const userId = pb.authStore.model?.id
  if (!userId) return PADRAO
  const lista = await pb.collection('parametros').getList(1, 1, { filter: `user_id = "${userId}"` })
  if (!lista.items.length) return PADRAO
  const r = lista.items[0]
  return {
    id: r.id,
    meta_contratos: Number(r.meta_contratos) || 0,
    meta_taxa: Number(r.meta_taxa) || 0,
    responsavel: (r.responsavel as string) || PADRAO.responsavel,
    realizado_mensal: lerJson<Record<string, number>>(r.realizado_mensal, {}),
    cronometros: lerJson(r.cronometros, PADRAO.cronometros),
    cronometro_som: r.cronometro_som !== false,
    checks: lerJson<Record<string, boolean>>(r.checks, {}),
  }
}

export async function salvarParametros(
  dados: Partial<ParametrosSalvos>,
): Promise<ParametrosSalvos> {
  const userId = pb.authStore.model?.id
  if (!userId) throw new Error('É preciso estar logado para salvar.')
  const atual = await carregarParametros()
  const corpo = {
    user_id: userId,
    meta_contratos: dados.meta_contratos ?? atual.meta_contratos,
    meta_taxa: dados.meta_taxa ?? atual.meta_taxa,
    responsavel: dados.responsavel ?? atual.responsavel,
    realizado_mensal: JSON.stringify(dados.realizado_mensal ?? atual.realizado_mensal),
    cronometros: JSON.stringify(dados.cronometros ?? atual.cronometros),
    cronometro_som: dados.cronometro_som ?? atual.cronometro_som,
    checks: JSON.stringify(dados.checks ?? atual.checks),
  }
  if (atual.id) {
    await pb.collection('parametros').update(atual.id, corpo)
  } else {
    await pb.collection('parametros').create(corpo)
  }
  return { ...atual, ...dados } as ParametrosSalvos
}

/* ---------- conversão para o motor ---------- */

export function paraParametros(l: Partial<Licitacao>): Parametros {
  return {
    inicial: Number(l.inicial) || 0,
    orcamento: Number(l.orcamento) || 0,
    interv: Number(l.intervalo) || 0,
    tipo: (l.tipo_intervalo as TipoIntervalo) || 'R$',
    extra: Number(l.extra) || 0,
    piso: Number(l.piso) || 0,
    objeto: l.objeto || 'Obras/Serviços de Engenharia',
  }
}
