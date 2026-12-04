/**
 * Hook TEMPORÁRIO de diagnóstico (remover após investigar): simula o cadastro
 * pelo MESMO caminho do endpoint /api/collections/users/records (RecordUpsert,
 * que passa pelos hooks onRecordCreateRequest, inclusive a trava de domínio) e
 * dispara o e-mail de verificação via $mails.sendRecordVerification — para
 * provar create 200 + e-mail sent, ou capturar o erro completo de validação.
 *
 * O global do JSVM é routerAdd (routeAdd NÃO existe — ReferenceError no load
 * do arquivo, a rota não registra e o PocketBase responde o 404 padrão dele).
 * /backend/v1/* TAMBÉM chega ao PocketBase (aparece no log de requests com o
 * 404 "File not found." do próprio roteador) — o 404 antigo era este bug.
 */
routerAdd(
  'GET',
  '/debugx/create-user',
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
      var enviado = false
      try {
        $mails.sendRecordVerification(email)
        enviado = true
      } catch (errMail) {
        enviado = false
      }
      return c.json(200, { ok: true, acao: acao, id: record.id, emailEnviado: enviado })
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
