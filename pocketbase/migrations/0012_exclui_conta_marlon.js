/**
 * Mantém a conta marlon_martins@construtoraplanner.com.br EXCLUÍDA.
 *
 * Contexto: o usuário pediu a exclusão definitiva dessa conta, e ela já foi
 * apagada pelo painel Skip Cloud (DELETE 204 às 14:37:48 UTC de 2026-12-04).
 * Porém as migrations 0009/0010/0011 (aplicadas e imutáveis) recriam/garantem
 * a conta em cada apply. Esta migration roda DEPOIS delas e desfaz o efeito:
 * apaga a conta se ela existir, garantindo que applies futuros a removam de
 * novo — a exclusão persiste.
 *
 * Idempotente e inofensiva em banco vazio: se não houver nenhuma conta com
 * esse e-mail, não faz nada (não lança).
 */
migrate(
  (app) => {
    const email = 'marlon_martins@construtoraplanner.com.br'
    // findRecordsByFilter devolve [] quando nada casa — nunca lança.
    const alvos = app.findRecordsByFilter(
      '_pb_users_auth_',
      'email = "' + email + '"',
      '-created',
      10,
      0,
    )
    if (alvos.length === 0) {
      console.log('[0012] conta marlon não existe — nada a fazer')
      return
    }
    for (const r of alvos) {
      app.delete(r)
      console.log('[0012] conta marlon apagada (exclusão definitiva mantida)')
    }
  },
  (app) => {
    // Reversão: nada a desfazer — a exclusão é o estado pedido pelo usuário.
    void app
  },
)
