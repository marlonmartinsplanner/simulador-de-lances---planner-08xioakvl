/* Migração 0021 — aba Certames: cadastro compartilhado de licitações (estilo ERP).
   Cria a coleção `sim_certames` com as MESMAS regras de sim_licitacoes:
   todas as operações exigem usuário autenticado e confirmado, SEM filtro de
   dono — todos veem os mesmos certames, e `criada_por`/`criada_por_email`
   registram quem cadastrou. Idempotente: se a coleção já existir, apenas
   reafirma as regras. */
migrate(
  (app) => {
    const regra = "@request.auth.id != '' && @request.auth.verified = true"
    let colecao = null
    try {
      colecao = app.findCollectionByNameOrId('sim_certames')
    } catch (_) {
      colecao = null
    }
    if (!colecao) {
      colecao = new Collection({
        name: 'sim_certames',
        type: 'base',
        fields: [
          new Field({ name: 'cert_id', type: 'text', required: true }),
          new Field({ name: 'nome', type: 'text', required: true, maxSize: 300 }),
          new Field({
            name: 'classificacao',
            type: 'select',
            maxSelect: 1,
            values: ['INTERESSE', 'SO_CADASTRO'],
          }),
          new Field({ name: 'portal', type: 'text', maxSize: 300 }),
          new Field({ name: 'objeto', type: 'text', maxSize: 2000 }),
          new Field({ name: 'orgao', type: 'text', maxSize: 300 }),
          new Field({ name: 'municipio', type: 'text', maxSize: 200 }),
          new Field({ name: 'valor', type: 'number' }),
          new Field({ name: 'sessao_em', type: 'text', maxSize: 40 }),
          new Field({ name: 'criada_em', type: 'text', maxSize: 40 }),
          new Field({ name: 'criada_por', type: 'text', maxSize: 200 }),
          new Field({ name: 'criada_por_email', type: 'text', maxSize: 200 }),
        ],
        listRule: regra,
        viewRule: regra,
        createRule: regra,
        updateRule: regra,
        deleteRule: regra,
      })
      app.save(colecao)
    } else {
      colecao.listRule = regra
      colecao.viewRule = regra
      colecao.createRule = regra
      colecao.updateRule = regra
      colecao.deleteRule = regra
      app.save(colecao)
    }
  },
  (app) => {
    try {
      const colecao = app.findCollectionByNameOrId('sim_certames')
      app.delete(colecao)
    } catch (_) {
      // já não existe — nada a fazer no rollback
    }
  },
)
