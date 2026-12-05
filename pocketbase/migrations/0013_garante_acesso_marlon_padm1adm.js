/**
 * Garante ACESSO com a senha Padm1adm à conta marlon_martins@construtoraplanner.com.br.
 *
 * Contexto (v0.0.41): o usuário apagou os usuários pelo painel Skip Cloud e
 * tentou logar com marlon_martins@ + Padm1adm, recebendo "E-mail ou senha
 * incorretos.". Logs de hooks (15:19–15:24 UTC) mostram a conta EXISTINDO e
 * CONFIRMADA — a falha é de SENHA: a conta recriada pela 0011 tinha a senha
 * provisória Pl@nner#2025*Lances, e a exclusão pelo painel pode ter deixado
 * versões recriadas com qualquer senha. A intenção ATUAL e explícita do
 * usuário é entrar com marlon_martins@ + Padm1adm.
 *
 * Esta migration roda DEPOIS da 0012 (que apaga a conta em todo apply) e
 * DESFAZ a exclusão + garante, a cada apply:
 *
 *   1. A conta EXISTE — se foi apagada (0012, painel), recria.
 *   2. verified=true sempre.
 *   3. A senha é FORÇADA para Padm1adm a cada apply — o painel vem apagando/
 *      alterando contas, então toda nova versão publicada restaura o acesso.
 *
 * Idempotente: sempre termina com a conta existindo, verificada e com Padm1adm.
 * Em banco vazio (cópias do projeto) cria a conta do zero, sem lançar.
 */
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    const email = 'marlon_martins@construtoraplanner.com.br'
    const senha = 'Padm1adm'
    const nome = 'Marlon Martins'

    // findRecordsByFilter devolve [] quando nada casa — nunca lança.
    const existentes = app.findRecordsByFilter(
      '_pb_users_auth_',
      'email = "' + email + '"',
      '-created',
      10,
      0,
    )

    // Apaga duplicatas que o painel possa ter deixado (mantém a mais antiga).
    let registro = null
    for (let i = 0; i < existentes.length; i++) {
      if (registro === null) {
        registro = existentes[i]
      } else {
        app.delete(existentes[i])
        console.log('[0013] duplicata da conta marlon apagada')
      }
    }

    if (registro === null) {
      registro = new Record(users)
      registro.setEmail(email)
      registro.setPassword(senha)
      registro.set('name', nome)
      registro.setVerified(true)
      app.save(registro)
      console.log('[0013] conta marlon AUSENTE — recriada verified=true com senha Padm1adm')
      return
    }

    // Força o estado garantido: verified=true e senha Padm1adm.
    registro.setPassword(senha)
    registro.setVerified(true)
    registro.set('name', nome)
    app.save(registro)
    console.log('[0013] conta marlon garantida: verified=true + senha Padm1adm forçada')
  },
  (app) => {
    // Reversão: nada a desfazer — o acesso com Padm1adm é o estado pedido.
    void app
  },
)
