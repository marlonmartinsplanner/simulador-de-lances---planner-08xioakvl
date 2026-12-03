migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    // Permite a própria pessoa criar a conta (cadastro). Sem isso, o botão
    // "Criar conta" recebe "Failed to create record" e ninguém entra.
    users.createRule = ''
    app.save(users)
  },
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    users.createRule = null
    app.save(users)
  },
)
