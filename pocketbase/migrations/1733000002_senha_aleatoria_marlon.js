/**
 * Troca a senha da conta marlon_martins@construtoraplanner.com.br por um valor
 * aleatório forte, gerado NA HORA da execução.
 *
 * Motivo: migrações anteriores (0010, 0011, 0013) gravavam uma senha fixa no
 * código, o que deixava a conta acessível a quem lesse o repositório. Como
 * migrações aplicadas não podem ser editadas, esta roda por último e sobrepõe
 * a senha fixa.
 *
 * Segurança: o valor gerado NÃO é gravado em código, log, erro ou qualquer
 * registro. O dono redefine a senha pelo painel administrativo ou pelo fluxo
 * de redefinição por e-mail.
 *
 * Não cria a conta: se ela não existir, não faz nada.
 */
migrate(
  (app) => {
    // Localiza a conta pelo e-mail exato (limit 1, offset 0).
    const encontrados = app.findRecordsByFilter(
      '_pb_users_auth_',
      'email = {:email}',
      '-created',
      1,
      0,
      { email: 'marlon_martins@construtoraplanner.com.br' },
    )

    if (encontrados.length === 0) {
      return
    }

    // 40 caracteres aleatórios gerados criptograficamente pelo PocketBase.
    const novaSenha = $security.randomString(40)

    const registro = encontrados[0]
    registro.setPassword(novaSenha)
    app.save(registro)
  },
  (app) => {
    // Reversão: não há como recuperar a senha aleatória descartada, e
    // restaurar a senha fixa anterior é justamente o que se quer evitar.
    void app
  },
)
