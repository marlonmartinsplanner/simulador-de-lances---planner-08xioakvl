/**
 * Multicompartilhamento (pedido do usuário): todas as licitações/simulações
 * salvas e a auditoria ficam visíveis para TODOS os usuários logados.
 *
 * - sim_licitacoes: espelho compartilhado das licitações salvas (snapshot JSON
 *   por licitação + nome/e-mail de quem criou). Qualquer autenticado lê/escreve
 *   tudo; não autenticado não acessa nada.
 * - sim_auditoria: eventos globais de auditoria, cada um com o autor (quem /
 *   e-mail) além de ação, data/hora e licitação de origem.
 *
 * Nunca edita coleções existentes (licitacoes/rodadas/parametros ficam intatos).
 */
migrate(
  (app) => {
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
)
