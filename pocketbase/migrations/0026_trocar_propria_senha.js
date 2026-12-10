/// <reference path="../pb_data/types.d.ts" />

/* Migração 0026 — TROCAR A PRÓPRIA SENHA (usuário comum, sem depender do master).
 *
 * Abre a updateRule da coleção users para o PRÓPRIO usuário autenticado, com
 * travas para que a abertura sirva APENAS à troca de senha:
 *   - somente o próprio registro (id = @request.auth.id);
 *   - nenhum outro campo pode ser submetido (nome, permissões pode_*, is_master,
 *     bloqueado, verified, email, avatar...: tudo :isset = false);
 *   - é preciso vir password + passwordConfirm + oldPassword (a troca nativa do
 *     PocketBase exige a senha atual correta — erro 400 quando errada).
 * O master continua com o poder total que já tinha (a regra antiga fica como um
 * OU na mesma updateRule) — nada do fluxo de redefinição muda.
 *
 * Nota: os campos de sistema password/verified/email não aparecem como
 * @request.body.* em todas as versões; passwordConfirm e oldPassword nunca
 * fazem parte do record (só parâmetros de auth). A trava de campos, portanto,
 * lista explicitamente TODOS os campos graváveis do schema + email/verified.
 *
 * Reversa: volta a updateRule ao estado da 0024 (só master).
 */
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    users.updateRule =
      // Master: pode tudo (estado anterior, preservado).
      "@request.auth.id != '' && @request.auth.is_master = true" +
      ' || ' +
      // Próprio usuário: TROCA DE SENHA apenas — password vem sempre no corpo da
      // troca; qualquer outro campo submetido (ou ausência de oldPassword) nega.
      '(id = @request.auth.id && @request.body.password:isset = true && ' +
      '@request.body.passwordConfirm:isset = true && ' +
      '@request.body.oldPassword:isset = true && ' +
      '@request.body.name:isset = false && @request.body.email:isset = false && ' +
      '@request.body.avatar:isset = false && @request.body.verified:isset = false && ' +
      '@request.body.pode_ler:isset = false && @request.body.pode_editar:isset = false && ' +
      '@request.body.pode_cadastrar:isset = false && @request.body.pode_excluir:isset = false && ' +
      '@request.body.bloqueado:isset = false && @request.body.is_master:isset = false && ' +
      '@request.body.ultimo_login:isset = false)'
    app.save(users)
  },
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    users.updateRule = "@request.auth.id != '' && @request.auth.is_master = true"
    app.save(users)
  },
)
