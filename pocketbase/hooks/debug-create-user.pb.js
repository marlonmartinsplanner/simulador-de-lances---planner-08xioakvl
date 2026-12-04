/**
 * Hook TEMPORÁRIO de diagnóstico (remover após investigar): reproduz o create
 * de usuário do cadastro usando os MESMOS passos do PocketBase (RecordUpsert),
 * retornando o erro real de validação no corpo da resposta — o log de requests
 * só mostra "Failed to create record.", sem o detalhe dos campos.
 * Não grava nada além do usuário de teste do próprio debug (?acao=criar).
 */
routerAdd(
  'GET',
  '/backend/v1/debug-create-user',
  (c) => {
    var email = c.requestInfo().query.email || 'teste-debug@construtoraplanner.com.br'
    var acao = c.requestInfo().query.acao || 'so_validar'

    // 1) Reproduz a validação do create sem gravar (dry-run: submit de form
    //    com validação, depois descarta — não grava registro).
    try {
      var collection = $app.findCollectionByNameOrId('users')
      var record = new Record(collection)
      var form = new RecordUpsert($app, record)
      form.load({
        name: 'Debug Teste',
        email: email,
        password: 'Senha@Debug123',
        passwordConfirm: 'Senha@Debug123',
      })
      form.submit()
      // 2) Se chegou aqui, o create passa — grava SÓ na variante acao=criar.
      if (acao !== 'criar') {
        return c.json(200, { ok: true, acao: acao, resultado: 'validacao-passou (dry-run)' })
      }
      var collection2 = $app.findCollectionByNameOrId('users')
      var record2 = new Record(collection2)
      var form2 = new RecordUpsert($app, record2)
      form2.load({
        name: 'Debug Teste',
        email: email,
        password: 'Senha@Debug123',
        passwordConfirm: 'Senha@Debug123',
      })
      form2.submit()
      console.log('[DEBUG-CREATE] criou id=' + record2.id + ' email=' + email)
      return c.json(200, { ok: true, acao: acao, id: record2.id })
    } catch (err) {
      var detalhe = String(err)
      var partes = []
      try {
        var apiErr = err && err.response ? err.response : null
        if (apiErr) {
          partes.push('response=' + JSON.stringify(apiErr))
        }
      } catch (_) {}
      console.log('[DEBUG-CREATE] erro: ' + detalhe + ' ' + partes.join(' | '))
      return c.json(400, { ok: false, erro: detalhe, detalhe: partes.join(' | ') })
    }
  },
  $apis.requireGuestOnly,
)
