/**
 * Link do e-mail de confirmação de cadastro apontando para o PREVIEW.
 *
 * TEMPORÁRIO: a URL abaixo aponta para o preview do app, porque a rota
 * /verify-email ainda não existe na produção. Quando o usuário PUBLICAR a
 * versão, esta URL deve voltar para a produção:
 *   https://simulador-de-lances-planner.goskip.app/verify-email?token={TOKEN}
 *
 * Só o template de verificação da coleção users muda; o restante do e-mail
 * segue o padrão (assunto e texto iguais aos anteriores).
 */
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    users.verificationTemplate = {
      subject: 'Confirme seu cadastro no Skip',
      body:
        '<div style="font-family: Arial, sans-serif; color: #111827;">' +
        '<h2 style="font-weight: 400;">Bem-vindo(a) ao Skip</h2>' +
        '<p>Olá, confirme seu e-mail clicando no botão abaixo para começar a usar sua conta.</p>' +
        // TEMPORÁRIO: preview. Voltar para https://simulador-de-lances-planner.goskip.app ao publicar.
        '<p><a href="https://simulador-de-lances-planner-a95c9--preview.goskip.app/verify-email?token={TOKEN}" ' +
        'style="display: inline-block; padding: 12px 20px; background: #111827; color: #ffffff; text-decoration: none; border-radius: 6px;">' +
        'Confirmar e-mail</a></p>' +
        '<p style="font-size: 12px; color: #6b7280;">Se você não criou esta conta, ignore este e-mail.</p>' +
        '</div>',
    }
    app.save(users)
  },
  (app) => {
    // Reversão: volta a apontar para a produção (URL canônica).
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    users.verificationTemplate = {
      subject: 'Confirme seu cadastro no Skip',
      body:
        '<div style="font-family: Arial, sans-serif; color: #111827;">' +
        '<h2 style="font-weight: 400;">Bem-vindo(a) ao Skip</h2>' +
        '<p>Olá, confirme seu e-mail clicando no botão abaixo para começar a usar sua conta.</p>' +
        '<p><a href="https://simulador-de-lances-planner.goskip.app/verify-email?token={TOKEN}" ' +
        'style="display: inline-block; padding: 12px 20px; background: #111827; color: #ffffff; text-decoration: none; border-radius: 6px;">' +
        'Confirmar e-mail</a></p>' +
        '<p style="font-size: 12px; color: #6b7280;">Se você não criou esta conta, ignore este e-mail.</p>' +
        '</div>',
    }
    app.save(users)
  },
)
