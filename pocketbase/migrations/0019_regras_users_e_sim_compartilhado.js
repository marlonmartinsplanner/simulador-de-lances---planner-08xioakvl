/**
 * Reforço de segurança (decisão do usuário: MANTER compartilhamento estilo ERP
 * — todos os usuários autenticados veem as licitações de todos; NADA de filtro
 * de dono aqui, desfazendo o efeito da 0018 aplicada antes).
 *
 * - users.createRule: exige autenticação + domínio @construtoraplanner.com.br
 *   como string literal da própria regra da coleção (antes a trava de domínio
 *   vivia só no hook restringe-dominio-email.pb.js). Cadastro anônimo continua
 *   bloqueado — na prática nada muda, o bloqueio passa a ser também no banco.
 * - sim_licitacoes / sim_auditoria: TODAS as regras (list/view/create/update/
 *   delete) exigem usuário autenticado e confirmado, sem filtro de dono —
 *   compartilhamento entre todos preservado. Idempotente: reafirma as regras.
 *
 * NUNCA toque nas 0012/0013 (política da conta marlon) nem na 0016.
 */
migrate(
  (app) => {
    // 1) users: createRule autenticado + domínio literal.
    const users = app.findCollectionByNameOrId('users')
    users.createRule =
      "@request.auth.id != '' && @request.body.email ~ '@construtoraplanner.com.br'"
    app.save(users)

    // 2) sim_licitacoes: todas as regras exigem sessão de usuário confirmado,
    //    sem restrição de propriedade.
    const lics = app.findCollectionByNameOrId('sim_licitacoes')
    const regraLics = "@request.auth.id != '' && @request.auth.verified = true"
    lics.listRule = regraLics
    lics.viewRule = regraLics
    lics.createRule = regraLics
    lics.updateRule = regraLics
    lics.deleteRule = regraLics
    app.save(lics)

    // 3) sim_auditoria: idem.
    const aud = app.findCollectionByNameOrId('sim_auditoria')
    const regraAud = "@request.auth.id != '' && @request.auth.verified = true"
    aud.listRule = regraAud
    aud.viewRule = regraAud
    aud.createRule = regraAud
    aud.updateRule = regraAud
    aud.deleteRule = regraAud
    app.save(aud)
  },
  (app) => {
    // Rollback: volta ao estado anterior (users com a regra da 0017; sim_* com
    // as regras de propriedade da 0018). Intencionalmente simples: restaura o
    // que existia antes desta migração.
    const users = app.findCollectionByNameOrId('users')
    users.createRule =
      "@request.auth.id != '' && @request.body.email ~ '@construtoraplanner.com.br'"
    app.save(users)

    const regraLics = "@request.auth.id != ''"
    const lics = app.findCollectionByNameOrId('sim_licitacoes')
    lics.listRule = regraLics
    lics.viewRule = regraLics
    lics.createRule = regraLics
    lics.updateRule = regraLics
    lics.deleteRule = regraLics
    app.save(lics)

    const regraAud = "@request.auth.id != ''"
    const aud = app.findCollectionByNameOrId('sim_auditoria')
    aud.listRule = regraAud
    aud.viewRule = regraAud
    aud.createRule = regraAud
    aud.updateRule = regraAud
    aud.deleteRule = regraAud
    app.save(aud)
  },
)
