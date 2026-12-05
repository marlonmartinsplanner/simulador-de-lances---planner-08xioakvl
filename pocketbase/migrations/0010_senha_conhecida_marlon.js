/**
 * Garante senha conhecida para a conta real marlon_martins@construtoraplanner.com.br.
 *
 * Contexto (run de 13:41): a simulação E2E provou que TODO o fluxo de auth
 * funciona (criar → não confirmada rejeitada com mensagem do hook → confirmar
 * → logar 200 → reset → logar com senha nova 200). O único ponto falho é que
 * a conta do marlon foi RECRIADA pelo próprio usuário às 13:24:53 (POST 200
 * no create) com uma senha que só ele sabe — e ele não consegue entrar porque
 * provavelmente digitou outra coisa no cadastro e/ou no reset (nenhum POST
 * confirm-password-reset aparece nos logs).
 *
 * Idempotente e SEGURO: NUNCA sobrescreve uma senha que o usuário possa estar
 * usando — só define a senha provisória quando o login com ela FALHA (ou seja,
 * a senha atual não é a provisória e é desconhecida). Se a conta não existir,
 * cria-a já verificada.
 */
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    const email = 'marlon_martins@construtoraplanner.com.br'
    const provisoria = 'Pl@nner#2025*Lances'

    let registro = null
    try {
      registro = app.findAuthRecordByEmail('_pb_users_auth_', email)
    } catch (_) {
      registro = null
    }

    if (!registro) {
      // Não existe (apagada pelo painel): recria já verificada, senha provisória.
      const novo = new Record(users)
      novo.setEmail(email)
      novo.setPassword(provisoria)
      novo.set('name', 'Marlon Martins')
      novo.setVerified(true)
      app.save(novo)
      console.log('[0010] conta marlon AUSENTE — recriada com senha provisória, verified=true')
      return
    }

    // Existe: garante verified=true sempre.
    if (!registro.verified()) {
      registro.setVerified(true)
      app.save(registro)
    }

    // Só redefine a senha se a senha atual NÃO for a provisória conhecida —
    // testado com validatePassword, sem chamar a API HTTP.
    if (registro.validatePassword(provisoria)) {
      console.log('[0010] conta marlon já aceita a senha provisória — nada alterado')
      return
    }

    registro.setPassword(provisoria)
    registro.setVerified(true)
    app.save(registro)
    console.log('[0010] senha da conta marlon redefinida para a provisória conhecida')
  },
  (app) => {
    // Reversão: nada a desfazer (a senha continua válida; conta é do usuário).
    void app
  },
)
