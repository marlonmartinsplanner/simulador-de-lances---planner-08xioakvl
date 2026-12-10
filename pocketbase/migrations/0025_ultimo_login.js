/**
 * 0025 — campo ultimo_login (date, opcional) na coleção users.
 *
 * Gravado pelo hook auth-com-verificacao.pb.js em cada login BEM-SUCEDIDO
 * (validando a senha com record.validatePassword ANTES do e.next() nativo).
 * Vazio = nunca logou. O painel de gestão (gestao-usuarios.pb.js, ação
 * 'listar') devolve o campo bruto; o HTML formata em dd/mm/aaaa hh:mm.
 */
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('users')
    if (!col.fields.getByName('ultimo_login')) {
      col.fields.add(new DateField({ name: 'ultimo_login' }))
    }
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('users')
    try {
      col.fields.removeByName('ultimo_login')
      app.save(col)
    } catch (_) {
      /* campo já ausente — nada a reverter */
    }
  },
)
