/**
 * Login (auth-with-password) com mensagem própria para conta não confirmada.
 *
 * Contexto: com onlyVerified=true na coleção users (migration 0005), o
 * PocketBase devolve o MESMO erro para senha errada e para conta existente
 * porém não confirmada: 400 "Failed to authenticate." — o frontend não
 * consegue diferenciar os dois casos para mostrar "Confirme seu e-mail"
 * em vez de "E-mail ou senha incorretos".
 *
 * Aqui interceptamos o request de auth: se o e-mail existe e a conta está
 * NÃO verificada, substituímos a mensagem por uma identificável
 * ("Account has not confirmed the e-mail.", código "account_not_verified").
 * Tudo o que não for esse caso (senha errada, e-mail inexistente, 401…)
 * passa intocado pelo e.next() — o frontend mostra "E-mail ou senha
 * incorretos." para qualquer 400/401 de auth, e o aviso de CONEXÃO só
 * aparece quando a requisição não recebe resposta HTTP do servidor.
 *
 * IMPORTANTE: o caminho de sucesso termina chamando e.next() UMA vez, no
 * fim do handler — handler sem e.next() faz o PocketBase nunca escrever a
 * resposta e o cliente fica pendurado (mesmo comportamento do hook de
 * cadastro, restringe-dominio-email.pb.js).
 */

onRecordAuthRequest((e) => {
  var apenasChecagem = false
  try {
    // "withPassword" chega no body como identity/password; a checagem de
    // conta não confirmada só faz sentido quando há senha no corpo (login
    // por e-mail+senha). Outros métodos de auth passam direto.
    var corpo = e.requestInfo().body
    apenasChecagem = !corpo || !corpo['password']
  } catch (_) {
    apenasChecagem = false
  }

  if (apenasChecagem) {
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

  // Conta existe e NÃO confirmou o e-mail: erro identificável para o
  // frontend abrir a tela "Confirme seu e-mail" com botão de reenvio.
  if (registro && !registro.getBool('verified')) {
    throw new ApiError(400, 'Account has not confirmed the e-mail.', {
      identity: {
        code: 'account_not_verified',
        message:
          'Esta conta ainda não confirmou o e-mail. Use "Reenviar e-mail de confirmação" abaixo.',
      },
    })
  }

  // Todo o resto (senha errada, e-mail inexistente) segue o fluxo nativo.
  e.next()
}, 'users')
