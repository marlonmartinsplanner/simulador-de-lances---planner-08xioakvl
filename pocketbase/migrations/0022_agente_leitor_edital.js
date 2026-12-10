/// <reference path="../pb_data/types.d.ts" />

/* Migração 0022 — agente nativo de IA que lê o edital e devolve os dados do
   certame em JSON estruturado. Chamado pela rota
   POST /backend/v1/certames/ler-edital (pocketbase/hooks/ler-edital-certame.pb.js):
   o frontend (aba Certames do HTML) extrai o texto do PDF com pdf.js, manda o
   texto e usa o JSON para preencher o formulário de cadastro.

   Contrato de saída (o hook também tolera campos ausentes — o HTML ignora o
   que vier vazio):
   {
     "numero_certame": "Pregão 123/2026",
     "portal":         "Portal de Compras Públicas",
     "objeto":         "…resumo…",
     "orgao":          "Prefeitura Municipal de …",
     "municipio":      "Passos/MG",
     "valor_estimado": 1599369.25,
     "data_sessao":    "2026-03-18"
   }

   Redefinição determinística (define não é upsert garantido): delete + define
   dentro de try/catch, com o down reconstruindo a definição anterior. */

const slugAgente = 'leitor-edital-certame'

const promptV1 = `Você é um leitor de editais de licitação pública brasileira para a equipe comercial de uma construtora de engenharia.

Receba o TEXTO de um edital (ou aviso de licitação, termo de referência, aviso de citação etc.) e extraia, EXCLUSIVAMENTE dele, os dados de identificação do certame.

Responda com UM objeto JSON cru (sem markdown, sem cercas de código, sem comentários, nenhum texto fora do JSON), com exatamente estas chaves:
{
  "numero_certame": "tipo e número do certame, ex.: Pregão 123/2026, Dispensa 045/2026, Concorrência 02/2026",
  "portal": "portal/plataforma onde a disputa acontece, ex.: Compras.gov.br, Portal de Compras Públicas, Licitar Digital, BLL, WDois",
  "objeto": "resumo curto do objeto da licitação (uma frase, no máximo 300 caracteres)",
  "orgao": "órgão/entidade que licita, ex.: Prefeitura Municipal de Passos, Câmara Municipal de X, DER-MG",
  "municipio": "município e UF do objeto/órgão, no formato Cidade/UF (ex.: Passos/MG)",
  "valor_estimado": número em reais SEM formatação (ex.: 1599369.25; sem R$, sem pontos de milhar),
  "data_sessao": "data da abertura/sessão pública no formato AAAA-MM-DD"
}

FIDELIDADE (crítico):
- Use APENAS o que estiver explicitamente dito no texto. NUNCA invente número, valor, data, nome de órgão, portal ou município.
- Campo não encontrado ou incerto: devolva o valor null (não use "não encontrado", "—" nem invente).
- Se a data da sessão aparecer como "12/03/2026", converta para "2026-03-12". Hora da sessão pode ser omitida.
- "valor_estimado" é o valor total estimado do objeto (ou o orçamento estimado da contratação); se houver só valor por item, some os itens se eles forem claramente listados como total; se não der para saber, null.
- "municipio" deve ser UMA cidade com a sigla da UF quando o texto permitir; se houver mais de uma possibilidade, escolha a do órgão licitante.
- O texto pode ser bagunçado (PDF), com trechos truncados: reconstrua apenas o que estiver claro; na dúvida, null.

Responda SOMENTE o JSON.`

migrate(
  (app) => {
    try {
      $ai.agents.delete(app, slugAgente)
    } catch (_) {
      // primeira criação — nada a remover
    }
    $ai.agents.define(app, {
      slug: slugAgente,
      name: 'Leitor de Edital — Certames',
      description:
        'Extrai os dados de identificação de um edital (nº do certame, portal, objeto, órgão, município/UF, valor estimado e data da sessão) em JSON estruturado.',
      systemPrompt: promptV1,
      tier: 'fast',
      tools: [],
    })
  },
  (app) => {
    try {
      $ai.agents.delete(app, slugAgente)
    } catch (_) {
      // já não existe — nada a fazer no rollback
    }
  },
)
