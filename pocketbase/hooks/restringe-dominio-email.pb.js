/**
 * Trava de domínio no cadastro: só @construtoraplanner.com.br (case-insensitive).
 * Vale também para alteração de e-mail pelo próprio usuário (onRecordUpdateRequest),
 * para ninguém trocar o e-mail por um de outro domínio depois de criada a conta.
 *
 * IMPORTANTE: o caminho de SUCESSO precisa terminar chamando e.next() — se o
 * handler termina sem e.next(), o PocketBase pula a gravação e NUNCA escreve a
 * resposta, e o cliente fica pendurado até o timeout. A rejeição lança um
 * ApiError com validationData, que aborta a corrente e anexa a mensagem ao
 * campo "email" do erro de validação.
 *
 * O PocketBase valida o formato do e-mail; aqui validamos o DOMÍNIO, que nenhuma
 * regra de coleção cobre. Toda a lógica fica inline no callback: o JSVM executa
 * os callbacks em pool separado e top-level functions/vars dão ReferenceError.
 *
 * DIAGNÓSTICO: o PocketBase responde "Failed to create record." (400 genérico,
 * sem detalhe de campo) quando o erro da gravação NÃO é de validação. Por isso
 * o e.next() do cadastro fica embrulhado em try/catch que registra o erro real
 * em console (aba hooks dos logs) antes de relançá-lo sem alterar a resposta.
 *
 * E-MAIL DUPLICADO (causa do 400 genérico de 14:37 UTC): o PocketBase valida
 * o unique do e-mail DEPOIS do hook, e essa falha de validação vem acriançada
 * como "Failed to create record." (400 genérico, sem detalhe de campo) — o
 * usuário não entende. Checamos ANTES de gravar: se o e-mail já existe,
 * devolvemos ApiError 400 com validationData no campo "email" (objeto único),
 * que o frontend (TelaLogin) reconhece como "e-mail já cadastrado" e oferece
 * o reenvio da confirmação — em vez do erro genérico.
 */

// Cadastro: só o domínio Planner. A conta nasce NÃO verificada: o frontend
// (TelaLogin) dispara requestVerification logo após o create — o PocketBase
// NÃO envia o e-mail de confirmação no create (só no request-verification) —
// e o login só passa para contas verified=true (onlyVerified na coleção,
// migration 0005). NÃO setar setVerified(true) aqui — anularia a confirmação.
onRecordCreateRequest((e) => {
  var email = ''
  try {
    email = e.record.email() || ''
  } catch (err) {
    email = ''
  }
  console.log('[cadastro-users] create recebido para: ' + String(email))
  var partes = String(email).trim().toLowerCase().split('@')
  var dominio = partes.length === 2 ? partes[1] : ''
  if (dominio !== 'construtoraplanner.com.br') {
    console.log('[cadastro-users] rejeitado: domínio fora da trava -> ' + dominio)
    throw new ApiError(
      400,
      'Somente e-mails com o domínio @construtoraplanner.com.br podem se cadastrar.',
      {
        email: {
          code: 'invalid_domain',
          message: 'Use um e-mail com o domínio @construtoraplanner.com.br.',
        },
      },
    )
  }
  // E-mail JÁ CADASTRADO: checa ANTES de gravar, para o usuário ver a mensagem
  // clara ("já está cadastrado") em vez do genérico "Failed to create record.",
  // que esconde o motivo e parece erro do sistema (caso das 14:37 UTC).
  var duplicado = null
  try {
    duplicado = e.app.findFirstRecordByData('users', 'email', String(email).trim().toLowerCase())
  } catch (_) {
    duplicado = null
  }
  if (duplicado) {
    console.log('[cadastro-users] rejeitado: e-mail já cadastrado -> ' + String(email))
    throw new ApiError(400, 'Failed to create record.', {
      email: {
        code: 'validation_not_unique',
        message: 'Este e-mail já está cadastrado. Use a aba Entrar para acessar.',
      },
    })
  }
  // Caminho de sucesso: e.next() único, no final, depois das checagens.
  try {
    e.next()
    console.log('[cadastro-users] e.next() ok para: ' + String(email))
  } catch (errGravacao) {
    var detalhe = ''
    try {
      detalhe = JSON.stringify(errGravacao)
    } catch (_) {
      detalhe = ''
    }
    console.log('[cadastro-users] erro real na gravação: ' + String(errGravacao) + ' | ' + detalhe)
    throw errGravacao
  }
}, 'users')

// Troca de e-mail depois: continua só dentro do domínio Planner.
onRecordUpdateRequest((e) => {
  var email = ''
  try {
    email = e.record.email() || ''
  } catch (err) {
    email = ''
  }
  var partes = String(email).trim().toLowerCase().split('@')
  var dominio = partes.length === 2 ? partes[1] : ''
  if (dominio === 'construtoraplanner.com.br') {
    e.next()
    return
  }
  throw new ApiError(
    400,
    'Somente e-mails com o domínio @construtoraplanner.com.br podem se cadastrar.',
    {
      email: {
        code: 'invalid_domain',
        message: 'Use um e-mail com o domínio @construtoraplanner.com.br.',
      },
    },
  )
}, 'users')
