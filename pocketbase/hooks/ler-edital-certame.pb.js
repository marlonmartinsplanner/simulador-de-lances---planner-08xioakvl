/**
 * Rota POST /backend/v1/certames/ler-edital — IA do edital para a aba Certames.
 *
 * O frontend (iframe do HTML) extrai o texto do PDF com pdf.js e envia
 * { texto } por JSON. Aqui chamamos o AGENTE NATIVO de IA (migration 0022,
 * slug "leitor-edital-certame"), que devolve JSON cru com os dados do certame.
 * Nunca chamamos um LLM diretamente: o agente nativo é a via da plataforma.
 *
 * Erros: handler rejeita com throw ApiError (não return) e o caminho de
 * sucesso termina em e.json(200, saida) SEM e.next() — depois que a resposta
 * foi escrita com e.json(), um e.next() adicional desenha a resposta DUAS
 * vezes no mesmo socket e o cliente recebe "NetworkError quando tentando
 * buscar recurso" (era exatamente o bug do leitor: a IA lia, o servidor
 * gravava a resposta e ela nunca chegava ao navegador).
 *
 * Limite de texto: o agente recebe no máximo ~150k caracteres do edital
 * (suficiente para qualquer aviso/edital; evita estourar o contexto do modelo).
 */

routerAdd(
  'POST',
  '/backend/v1/certames/ler-edital',
  (e) => {
    var corpo = null
    try {
      corpo = e.requestInfo().body || {}
    } catch (_) {
      corpo = {}
    }
    var texto = String(corpo['texto'] || '').trim()
    var usuarioId = ''
    try {
      usuarioId = e.auth ? String(e.auth.id) : ''
    } catch (_) {
      usuarioId = ''
    }

    if (!usuarioId) {
      throw new ApiError(401, 'É preciso estar logado para ler o edital.')
    }
    if (!texto) {
      throw new ApiError(400, 'Envie o texto do edital para leitura.', {
        texto: {
          code: 'required',
          message: 'Envie o texto do edital para leitura.',
        },
      })
    }
    if (texto.length < 200) {
      throw new ApiError(400, 'Texto curto demais para leitura (mínimo 200 caracteres).', {
        texto: {
          code: 'too_short',
          message: 'Texto curto demais para leitura (mínimo 200 caracteres).',
        },
      })
    }
    if (texto.length > 150000) {
      texto = texto.slice(0, 150000)
    }

    var bruto = ''
    try {
      var resultado = $ai.agent('leitor-edital-certame').chat({
        user_id: usuarioId,
        message:
          'Extraia os dados de identificação do certame deste edital e responda ONLY JSON conforme instruções do sistema.\n\nTEXTO DO EDITAL:\n' +
          texto,
      })
      bruto = String((resultado && resultado.content) || '')
    } catch (errAgente) {
      console.log('[ler-edital] falha do agente: ' + String(errAgente))
      throw new ApiError(
        503,
        'A leitura por IA não está disponível agora. Tente de novo em instantes.',
      )
    }

    // Defesa: o agente pode embrulhar o JSON em cercas de código.
    var limpo = bruto
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/, '')
      .replace(/```\s*$/, '')
      .trim()
    var inicio = limpo.indexOf('{')
    var fim = limpo.lastIndexOf('}')
    if (inicio >= 0 && fim > inicio) limpo = limpo.slice(inicio, fim + 1)

    var dados = null
    try {
      dados = JSON.parse(limpo)
    } catch (_) {
      dados = null
    }
    if (!dados || typeof dados !== 'object') {
      console.log('[ler-edital] saída do agente não é JSON: ' + bruto.slice(0, 300))
      throw new ApiError(
        502,
        'A IA não conseguiu ler este edital (resposta inválida). Tente de novo.',
      )
    }

    // Normaliza o contrato: só as chaves esperadas, valores limpos.
    var saida = {
      numero_certame: String(dados['numero_certame'] || '').slice(0, 120),
      portal: String(dados['portal'] || '').slice(0, 80),
      objeto: String(dados['objeto'] || '').slice(0, 300),
      orgao: String(dados['orgao'] || '').slice(0, 160),
      municipio: String(dados['municipio'] || '').slice(0, 60),
      valor_estimado: null,
      data_sessao: '',
    }
    var valor = Number(dados['valor_estimado'])
    if (isFinite(valor) && valor > 0) {
      saida.valor_estimado = Math.round(valor * 100) / 100
    }
    var data = String(dados['data_sessao'] || '').trim()
    if (/^\d{4}-\d{2}-\d{2}$/.test(data)) {
      saida.data_sessao = data
    } else {
      var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(data)
      if (m) saida.data_sessao = m[3] + '-' + m[2] + '-' + m[1]
    }

    e.json(200, saida)
  },
  $apis.requireAuth(),
)
