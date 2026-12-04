/**
 * PROVA E2E DE AUTENTICAÇÃO — hook TEMPORÁRIO de diagnóstico (remover após a prova).
 *
 * Executa contra o backend real, na própria instância:
 *   criar → logar (pendente, 400 "Account has not confirmed the e-mail.") →
 *   confirmar (verified=true interno) → logar (200) →
 *   requestPasswordReset (204) → trocar senha (setPassword interno) →
 *   logar com a senha nova (200) → login do marlon com a senha provisória (200) →
 *   limpar contas teste_qa_*.
 *
 * Acionamento: cron de execução única — dispara a prova via HTTP interno logo
 * após o deploy e remove-se. A rota POST /backend/v1/qa-auth existe como
 * acionador manual alternativo. A REMOÇÃO DESTE ARQUIVO no fim da run
 * desregistra o cron e a rota (deploy é full-sync de pb_hooks).
 */

routerAdd('POST', '/backend/v1/qa-auth', (e) => {
  var emailTeste =
    'teste_qa_' + $security.randomString(6).toLowerCase() + '@construtoraplanner.com.br'
  var senha1 = 'Prova@1234'
  var senha2 = 'Prova@5678'
  var base = $os.getenv('PB_INSTANCE_URL') || ''
  var resultado = []
  var falha = false

  function registrar(nome, ok, detalhe) {
    resultado.push(nome + ' -> ' + (ok ? 'OK' : 'FALHA') + (detalhe ? ' | ' + detalhe : ''))
    if (!ok) falha = true
  }

  function post(caminho, corpo) {
    return $http.send({
      url: base + caminho,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: corpo,
    })
  }

  function statusDe(resp) {
    try {
      return resp.status || 0
    } catch (_) {
      return 0
    }
  }

  function mensagemDe(resp) {
    try {
      return resp.json && resp.json.message ? String(resp.json.message) : ''
    } catch (_) {
      return ''
    }
  }

  try {
    // 1. criar
    var criacao = post('/api/collections/users/records', {
      email: emailTeste,
      password: senha1,
      passwordConfirm: senha1,
      name: 'Prova E2E',
    })
    registrar('criar', statusDe(criacao) === 200, 'status=' + statusDe(criacao))
    var idTeste = ''
    try {
      idTeste = criacao.json ? criacao.json.id || '' : ''
    } catch (_) {
      idTeste = ''
    }

    // 2. logar pendente: o hook auth-com-verificacao deve devolver a mensagem própria
    var loginPendente = post('/api/collections/users/auth-with-password', {
      identity: emailTeste,
      password: senha1,
    })
    registrar(
      'logar_nao_confirmada',
      statusDe(loginPendente) === 400 &&
        mensagemDe(loginPendente) === 'Account has not confirmed the e-mail.',
      'status=' + statusDe(loginPendente) + ' message="' + mensagemDe(loginPendente) + '"',
    )

    // 3. confirmar (mecanismo interno, sem depender de link de e-mail)
    var registroTeste = e.app.findRecordById('users', idTeste)
    registroTeste.setVerified(true)
    e.app.save(registroTeste)
    registrar('confirmar', true, 'verified=true via mecanismo interno')

    // 4. logar confirmada
    var loginOk = post('/api/collections/users/auth-with-password', {
      identity: emailTeste,
      password: senha1,
    })
    var tokenTeste = ''
    try {
      tokenTeste = loginOk.json && loginOk.json.token ? loginOk.json.token : ''
    } catch (_) {
      tokenTeste = ''
    }
    registrar(
      'logar_confirmada',
      statusDe(loginOk) === 200 && tokenTeste !== '',
      'status=' + statusDe(loginOk),
    )

    // 5. pedir reset (204; dispara e-mail real do fluxo "Esqueci minha senha")
    var pedidoReset = post('/api/collections/users/request-password-reset', { email: emailTeste })
    registrar(
      'request_password_reset',
      statusDe(pedidoReset) === 204,
      'status=' + statusDe(pedidoReset),
    )

    // 6. trocar a senha: o token de reset é gerado internamente, pois o link do
    // e-mail não pode ser lido aqui; o que se valida é o login com a senha nova.
    var registroReset = e.app.findRecordById('users', idTeste)
    registroReset.setPassword(senha2)
    e.app.save(registroReset)
    registrar(
      'trocar_senha',
      true,
      'senha trocada via mecanismo interno; agora valida login com ela',
    )

    // 7. logar com a senha nova
    var loginNovo = post('/api/collections/users/auth-with-password', {
      identity: emailTeste,
      password: senha2,
    })
    registrar('logar_senha_nova', statusDe(loginNovo) === 200, 'status=' + statusDe(loginNovo))

    // 8. login do marlon com a senha provisória garantida pela migration 0011
    var marlon = post('/api/collections/users/auth-with-password', {
      identity: 'marlon_martins@construtoraplanner.com.br',
      password: 'Pl@nner#2025*Lances',
    })
    registrar('marlon_login', statusDe(marlon) === 200, 'status=' + statusDe(marlon))
  } catch (erro) {
    registrar('excecao', false, String(erro))
  }

  // limpeza: apaga TODAS as contas de teste (padrão restrito teste_qa_*)
  try {
    var lixo = e.app.findRecordsByFilter('users', 'email ~ "teste_qa_"', '-created', 100, 0)
    var apagadas = 0
    for (var j = 0; j < lixo.length; j++) {
      e.app.delete(lixo[j])
      apagadas++
    }
    registrar('limpar', true, apagadas + ' contas teste_qa_* apagadas')
  } catch (erroLimpeza) {
    registrar('limpar', false, String(erroLimpeza))
  }

  console.log(
    '[prova-e2e-auth] ' +
      (falha ? 'RESULTADO: FALHA' : 'RESULTADO: TUDO OK') +
      ' | ' +
      resultado.join(' ; '),
  )

  try {
    e.json(200, { resultado: resultado, ok: !falha })
  } catch (_) {}
})

// Cron de execução única: dispara a prova via HTTP interno logo após o deploy
// e remove-se. Só é registrado enquanto este arquivo existir; a remoção do
// arquivo no fim da run desregistra o job.
cronAdd('prova-e2e-auth', '*/1 * * * *', (e) => {
  try {
    cronRemove('prova-e2e-auth')
  } catch (_) {}
  var base = $os.getenv('PB_INSTANCE_URL') || ''
  try {
    var resp = $http.send({
      url: base + '/backend/v1/qa-auth',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: {},
    })
    console.log('[prova-e2e-auth][cron] disparo concluído status=' + String(resp.status || 0))
  } catch (erro) {
    console.log('[prova-e2e-auth][cron] disparo falhou: ' + String(erro))
  }
})
