/**
 * Link do e-mail de redefinição de senha apontando para o PREVIEW.
 *
 * Replica o padrão acordado da migration 0006 (verify-email): enquanto a
 * produção não tem a rota /reset-password publicada, o template aponta para o
 * preview, onde a rota já responde. TEMPORÁRIO — ao PUBLICAR a versão em
 * produção, este link deve voltar para:
 *   https://simulador-de-lances-planner.goskip.app/reset-password?token={TOKEN}
 * (mesmo combinado do verify-email — ver migrations 0006/0008.)
 *
 * O fluxo nativo do PocketBase (users.requestPasswordReset → e-mail →
 * users.confirmPasswordReset) é público e não exige mudança de regras: a
 * updateRule da coleção users (migration 0026) NÃO é alterada aqui.
 */
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    users.resetPasswordTemplate = {
      subject: 'Redefina sua senha no Skip',
      body:
        '<div style="font-family: Arial, sans-serif; color: #111827;">' +
        '<h2 style="font-weight: 400;">Redefinição de senha</h2>' +
        '<p>Olá, recebemos um pedido para redefinir a sua senha. Clique no botão abaixo para escolher uma nova.</p>' +
        // TEMPORÁRIO: preview. Voltar para https://simulador-de-lances-planner.goskip.app ao publicar.
        '<p><a href="https://simulador-de-lances-planner-a95c9--preview.goskip.app/reset-password?token={TOKEN}" ' +
        'style="display: inline-block; padding: 12px 20px; background: #111827; color: #ffffff; text-decoration: none; border-radius: 6px;">' +
        'Redefinir senha</a></p>' +
        '<p style="font-size: 12px; color: #6b7280;">Se você não pediu a redefinição, ignore este e-mail.</p>' +
        '</div>',
    }
    app.save(users)
  },
  (app) => {
    // Reversão: volta a apontar para a produção (URL canônica).
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    users.resetPasswordTemplate = {
      subject: 'Redefina sua senha no Skip',
      body:
        '<div style="font-family: Arial, sans-serif; color: #111827;">' +
        '<h2 style="font-weight: 400;">Redefinição de senha</h2>' +
        '<p>Olá, recebemos um pedido para redefinir a sua senha. Clique no botão abaixo para escolher uma nova.</p>' +
        '<p><a href="https://simulador-de-lances-planner.goskip.app/reset-password?token={TOKEN}" ' +
        'style="display: inline-block; padding: 12px 20px; background: #111827; color: #ffffff; text-decoration: none; border-radius: 6px;">' +
        'Redefinir senha</a></p>' +
        '<p style="font-size: 12px; color: #6b7280;">Se você não pediu a redefinição, ignore este e-mail.</p>' +
        '</div>',
    }
    app.save(users)
  },
)
