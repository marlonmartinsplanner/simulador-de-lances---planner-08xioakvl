/**
 * auth-with-password: distingue CONTA INEXISTENTE de SENHA ERRADA.
 *
 * Por padrão o PocketBase responde o MESMO 400 "Failed to authenticate." para
 * os dois casos (para não revelar existência de contas). Depois do incidente
 * da v0.0.38 — a conta do marlon_martins@ foi APAGADA pelo painel e o usuário
 * passou dias tentando senha/redefinição contra uma conta que não existia mais
 * — passamos a sinalizar o caso inexistente com mensagem identificável:
 *   "No account found for this identity." (code "account_not_found")
 * O frontend (TelaLogin) reconhece esse texto e explica que o caminho é criar
 * a conta de novo — em vez do genérico "E-mail ou senha incorretos.".
 *
 * SENHA ERRADA segue o fluxo nativo intocado (e.next()), para continuar
 * respondendo o 400 padrão — o frontend mostra "E-mail ou senha incorretos."
 * SOMENTE nesse caso.
 *
 * Auditoria: cada tentativa de login registra o desfecho nos logs (aba hooks),
 * para nunca mais depender de adivinhação.
 *
 * ÚLTIMO LOGIN (migração 0025): quando a conta existe, está confirmada e
 * desbloqueada, gravamos ultimo_login no record ANTES do e.next() nativo.
 * Como este hook roda ANTES da validação nativa da senha, só vale carimbar
 * depois de conferir a senha com registro.validatePassword(corpo.password)
 * — tentativa com senha errada NÃO conta como login. Se a gravação falhar,
 * o login segue (melhor esforço silencioso, sem quebrar o fluxo).
 *
 * IMPORTANTE: o caminho de sucesso termina chamando e.next() UMA vez, no fim
 * do handler — handler sem e.next() faz o PocketBase nunca escrever a resposta
 * e o cliente fica pendurado (mesmo comportamento exigido pelos hooks de
 * cadastro e de confirmação de e-mail).
 */

onRecordAuthRequest((e) => {
  var corpo = null
  try {
    corpo = e.requestInfo().body
  } catch (_) {
    corpo = null
  }

  // Sem senha no corpo (login por outros métodos): passa direto.
  if (!corpo || !corpo['password']) {
    e.next()
    return
  }

  var identidade = ''
  try {
    identidade = String(corpo['identity'] || '')
  } catch (_) {
    identidade = ''
  }

  var registro = null
  try {
    registro = e.app.findAuthRecordByEmail('users', identidade)
  } catch (_) {
    registro = null
  }

  if (!registro) {
    console.log('[login-users] conta INEXISTENTE: ' + String(identidade))
    throw new ApiError(400, 'No account found for this identity.', {
      identity: {
        code: 'account_not_found',
        message: 'Não encontramos uma conta para este e-mail.',
      },
    })
  }

  if (!registro.getBool('verified')) {
    console.log('[login-users] conta NÃO confirmada: ' + String(identidade))
    throw new ApiError(400, 'Account has not confirmed the e-mail.', {
      identity: {
        code: 'account_not_verified',
        message:
          'Esta conta ainda não confirmou o e-mail. Use "Reenviar e-mail de confirmação" abaixo.',
      },
    })
  }

  // BLOQUEIO (migração 0024): usuário bloqueado pelo master não loga — o
  // authWithPassword já teria criado a sessão; recusamos aqui com 403 e
  // mensagem clara que o TelaLogin reconhece pelo código account_blocked.
  if (registro.getBool('bloqueado')) {
    console.log('[login-users] login RECUSADO (conta bloqueada): ' + String(identidade))
    throw new ApiError(403, 'Conta bloqueada. Fale com o administrador.', {
      identity: {
        code: 'account_blocked',
        message: 'Esta conta está bloqueada. Fale com o administrador.',
      },
    })
  }

  console.log('[login-users] conta existe e está confirmada: ' + String(identidade))

  // ÚLTIMO LOGIN (migração 0025): gravar só quando a senha está correta. Este
  // hook roda ANTES da validação nativa, então conferimos a senha aqui —
  // tentativa com senha errada NÃO atualiza o último login. Melhor esforço
  // silencioso: qualquer falha na gravação NUNCA quebra o login.
  var senhaInformada = ''
  try {
    senhaInformada = String(corpo['password'] || '')
  } catch (_) {
    senhaInformada = ''
  }
  var senhaOk = false
  try {
    senhaOk = registro.validatePassword(senhaInformada)
  } catch (_) {
    senhaOk = false
  }
  if (senhaOk) {
    try {
      registro.set('ultimo_login', new Date().toISOString())
      e.app.save(registro)
    } catch (errUlt) {
      console.log('[login-users] ultimo_login não gravado (seguindo): ' + String(errUlt))
    }
  } else {
    console.log('[login-users] senha ERRADA: ' + String(identidade))
  }

  e.next()
}, 'users')
