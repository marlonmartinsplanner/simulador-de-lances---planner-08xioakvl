/**
 * Repara o acesso do usuário marlon_martins@construtoraplanner.com.br.
 *
 * Diagnóstico (v0.0.38): a conta dele existia (criada pela migration 0005),
 * mas foi APAGADA pelo painel (DELETEs em /api/collections/_pb_users_auth_/
 * nos logs de 12:49–12:59) — daí o "E-mail ou senha incorretos." em qualquer
 * senha, inclusive após "Esqueci minha senha" (reset de conta inexistente
 * responde 200 de propósito e não muda nada).
 *
 * Idempotente: cria a conta APENAS se o e-mail não existir; se existir, não
 * toca em senha nem em nada — só garante verified=true. A senha abaixo é uma
 * PROVISÓRIA de recuperação: o usuário deve trocá-la pelo fluxo "Esqueci
 * minha senha" do app.
 */
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')

    try {
      const existente = app.findAuthRecordByEmail(
        '_pb_users_auth_',
        'marlon_martins@construtoraplanner.com.br',
      )
      // Já existe: apenas assegura o estado verificado. NÃO mexe na senha.
      if (!existente.verified()) {
        existente.setVerified(true)
        app.save(existente)
      }
      console.log('[0009] conta marlon existente — nada recriado')
      return
    } catch (_) {
      // Não existe ainda: cria abaixo com senha provisória de recuperação.
    }

    const record = new Record(users)
    record.setEmail('marlon_martins@construtoraplanner.com.br')
    record.setPassword('Pl@nner#2025*Lances')
    record.set('name', 'Marlon Martins')
    record.setVerified(true)
    app.save(record)
    console.log('[0009] conta marlon recriada com senha provisória')
  },
  (app) => {
    // Reversão: nada a desfazer — a conta é do usuário, nunca é apagada aqui.
    void app
  },
)
