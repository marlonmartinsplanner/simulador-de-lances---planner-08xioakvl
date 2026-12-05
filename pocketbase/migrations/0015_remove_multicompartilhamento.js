/**
 * Remove o multicompartilhamento (reversão às características da v0.0.45):
 * apaga as coleções sim_licitacoes e sim_auditoria criadas pela migration 0014.
 *
 * try/catch vazio para idempotência (o down da 0014 já fazia o mesmo trabalho).
 */
migrate(
  (app) => {
    try {
      const aud = app.findCollectionByNameOrId('sim_auditoria')
      app.delete(aud)
    } catch (_) {}
    try {
      const lics = app.findCollectionByNameOrId('sim_licitacoes')
      app.delete(lics)
    } catch (_) {}
  },
  (app) => {
    // down: recria as coleções da 0014 (caso a reversão precise ser desfeita)
    const simLics = new Collection({
      name: 'sim_licitacoes',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'lic_id', type: 'text', required: true, max: 80 },
        { name: 'nome', type: 'text', required: true, max: 300 },
        { name: 'snapshot', type: 'json', maxSize: 5000000 },
        { name: 'criada_em', type: 'text', max: 40 },
        { name: 'criada_por', type: 'text', max: 200 },
        { name: 'criada_por_email', type: 'text', max: 200 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [],
    })
    app.save(simLics)

    const simAud = new Collection({
      name: 'sim_auditoria',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'evento_id', type: 'text', required: true, max: 80 },
        { name: 'quando', type: 'text', max: 40 },
        { name: 'quem', type: 'text', max: 300 },
        { name: 'email', type: 'text', max: 200 },
        { name: 'licitacao', type: 'text', max: 300 },
        { name: 'local', type: 'text', max: 100 },
        { name: 'acao', type: 'text', max: 300 },
        { name: 'detalhe', type: 'text', max: 1000 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [],
    })
    app.save(simAud)
  },
)
