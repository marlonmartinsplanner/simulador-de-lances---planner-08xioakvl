/**
 * Confirmação de e-mail obrigatória no login:
 * - onlyVerified = true na coleção users → o PocketBase recusa authWithPassword
 *   de contas com verified=false (o e-mail de confirmação já é enviado no
 *   cadastro, template padrão da coleção).
 * - Cria o usuário do sistema marlon_martins@construtoraplanner.com.br
 *   (idempotente: se o e-mail já existe, NÃO sobrescreve nada — só garante
 *   verified=true para ele conseguir entrar).
 */
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    users.onlyVerified = true
    app.save(users)

    try {
      const existente = app.findAuthRecordByEmail(
        '_pb_users_auth_',
        'marlon_martins@construtoraplanner.com.br',
      )
      // Já existe: só assegura o estado verificado, sem tocar em mais nada.
      if (!existente.verified()) {
        existente.setVerified(true)
        app.save(existente)
      }
      return
    } catch (_) {
      // Não existe ainda: cria abaixo.
    }

    const record = new Record(users)
    record.setEmail('marlon_martins@construtoraplanner.com.br')
    record.setPassword('Pl@nner#2025*Lances')
    record.setName('Marlon Martins')
    record.setVerified(true)
    app.save(record)
  },
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    users.onlyVerified = false
    app.save(users)
  },
)
