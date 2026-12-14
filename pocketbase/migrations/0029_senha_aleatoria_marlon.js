/**
 * Invalida a senha fixa conhecida da conta marlon_martins@construtoraplanner.com.br.
 *
 * As migrations 0009–0013 gravaram senhas fixas no código. Migrations já
 * aplicadas não podem ser editadas, então esta roda POR ÚLTIMA (numeração
 * acima de todas) e redefine a senha para um valor aleatório forte gerado
 * na hora da execução. O valor NÃO é gravado em código, log ou registro.
 *
 * O dono da conta troca a senha pelo fluxo "Esqueci minha senha" do app.
 *
 * Se a conta não existir, a migration termina sem erro (nada a fazer).
 */
migrate(
  (app) => {
    const existentes = app.findRecordsByFilter(
      '_pb_users_auth_',
      'email = {:email}',
      '-created',
      1,
      0,
      { email: 'marlon_martins@construtoraplanner.com.br' },
    )
    if (existentes.length === 0) {
      return
    }
    const registro = existentes[0]
    registro.setPassword($security.randomString(40))
    app.save(registro)
  },
  (app) => {
    // Reversão: não há como recuperar a senha aleatória; nada a desfazer.
    void app
  },
)
