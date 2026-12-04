/**
 * PROBE TEMPORÁRIO (remover antes do commit) — prova E2E do fluxo de login.
 *
 * Cron de 1 minuto: a cada rodada executa uma única tentativa de login do
 * marlon (marlon_martins@ + Padm1adm) via $http.send contra a própria API e
 * registra no console o status exato (200/400) e, em caso de 400, o texto
 * bruto de error.response. Sem efeitos colaterais — nada é criado ou apagado.
 *
 * LEMBRETES do projeto: $http.send exige o body como STRING (JSON.stringify) —
 * objeto direto chega vazio no servidor.
 */
cronAdd('prova-login-marlon', '* * * * *', () => {
  var url = $os.getenv('PB_INSTANCE_URL') || ''
  if (url === '') {
    console.log('[prova-login] PB_INSTANCE_URL vazio — probe não roda')
    return
  }
  var body = JSON.stringify({
    identity: 'marlon_martins@construtoraplanner.com.br',
    password: 'Padm1adm',
  })
  var res = $http.send({
    url: url + '/api/collections/users/auth-with-password',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body,
  })
  var status = String(res.status)
  var texto = ''
  try {
    texto = JSON.stringify(res.json)
  } catch (_) {
    texto = String(res)
  }
  if (status === '200') {
    console.log('[prova-login] login marlon = 200 OK (senha Padm1adm aceita)')
  } else {
    console.log('[prova-login] login marlon = ' + status + ' | resposta: ' + texto)
  }
})
