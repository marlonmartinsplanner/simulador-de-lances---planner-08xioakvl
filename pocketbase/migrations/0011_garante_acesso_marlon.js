/**
 * Garante ACESSO à conta real marlon_martins@construtoraplanner.com.br.
 *
 * Contexto: logs de 14:18–14:20 (UTC) mostram a conta sendo APAGADA logo
 * depois de criada (DELETEs no painel Skip Cloud) e o usuário travado no login
 * com "E-mail ou senha incorretos.". A auditoria do código (v0.0.42) provou
 * que NENHUM hook, migration ou job agendado do projeto apaga contas — os
 * DELETEs vieram do painel (superuser). Esta migration garante o estado final:
 *
 *   1. A conta EXISTE — se foi apagada, recria.
 *   2. verified=true sempre.
 *   3. A senha é FORÇADA para a provisória Pl@nner#2025*Lances a cada apply
 *      (pedido explícito do usuário: sobrescreve a senha existente). Como
 *      migrations só rodam uma vez por versão aplicada, o efeito prático é:
 *      toda nova versão publicada devolve a senha provisória à conta do
 *      marlon, mesmo que o painel a tenha bagunçado.
 *
 * Idempotente por natureza: sempre termina com a conta existindo, verificada
 * e com a senha provisória.
 */
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    const email = 'marlon_martins@construtoraplanner.com.br'
    const senhaProvisoria = 'Pl@nner#2025*Lances'
    const nome = 'Marlon Martins'

    // Lookup por Map (nunca objeto indexado por variável).
    const existentes = app.findRecordsByFilter(
      '_pb_users_auth_',
      'email = "' + email + '"',
      '-created',
      10,
      0,
    )
    const porEmail = new Map()
    for (const r of existentes) {
      porEmail.set(r.email(), r)
    }

    let registro = porEmail.get(email) || null

    if (!registro) {
      registro = new Record(users)
      registro.setEmail(email)
      registro.setPassword(senhaProvisoria)
      registro.set('name', nome)
      registro.setVerified(true)
      app.save(registro)
      console.log('[0011] conta marlon AUSENTE — recriada verified=true com senha provisória')
      return
    }

    // Força o estado garantido: verified e senha provisória.
    registro.setPassword(senhaProvisoria)
    registro.setVerified(true)
    registro.set('name', nome)
    app.save(registro)
    console.log('[0011] conta marlon garantida: verified=true + senha provisória forçada')
  },
  (app) => {
    // Reversão: nada a desfazer — a conta é do usuário e deve continuar acessível.
    void app
  },
)
