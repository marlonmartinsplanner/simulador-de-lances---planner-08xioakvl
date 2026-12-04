/**
 * Hook TEMPORÁRIO de diagnóstico (remover após investigar): cria um usuário de
 * teste com o MESMO caminho do PocketBase (RecordUpsert, como o endpoint
 * /api/collections/users/records usa) e dispara o e-mail de verificação via
 * $mails.sendRecordVerification — para provar create 200 + e-mail sent.
 * A rejeição da trava de domínio continua valendo (só domínio Planner passa).
 */
routerAdd(
  'GET',
  '/backend/v1/debug-create-user',
  (c) => {
    var q = c.requestInfo().query
    var email = q.email || 'teste-debug@construtoraplanner.com.br'
    var acao = q.acao || 'so_validar'

    var collection = $app.findCollectionByNameOrId('users')
    var record = new Record(collection)
    var form = new RecordUpsert($app, record)
    form.load({
      name: 'Debug Teste',
      email: email,
      password: 'Senha@Debug123',
      passwordConfirm: 'Senha@Debug123',
    })
    try {
      form.submit()
      if (acao !== 'criar') {
        return c.json(200, { ok: true, acao: acao, resultado: 'validacao-passou (dry-run)' })
      }
      var verificado = false
      try {
        $mails.sendRecordVerification(email)
        verificado = true
      } catch (errMail) {
        verificado = false
      }
      return c.json(200, { ok: true, acao: acao, id: record.id, emailEnviado: verificado })
    } catch (err) {
      var partes = []
      try {
        partes.push('response=' + JSON.stringify(err.response))
      } catch (_) {}
      try {
        partes.push('raw=' + JSON.stringify(err.raw))
      } catch (_) {}
      return c.json(400, { ok: false, erro: String(err), detalhe: partes.join(' | ') })
    }
  },
  $apis.requireGuestOnly,
)
