/// <reference path="../pb_data/types.d.ts" />

/* Migração 0023 — reparo da coleção `sim_certames` (aba Certames).
   A 0021 criou a coleção com `new Field({...})`, construtor que NÃO existe no
   JSVM de migrações — o PocketBase descartou o array `fields` silenciosamente
   e a coleção foi parar SEM campos e com listRule nula: todo list devolvia 403
   "Only superusers can perform this action." e todo create devolvia 400
   "Failed to create record." ("salvar certame no servidor" com erro).
   Aqui recriamos a coleção do zero com os campos corretos (construtores
   tipados) e as regras ERP: autenticado + verificado, sem filtro de dono. */

migrate(
  (app) => {
    var regra = "@request.auth.id != '' && @request.auth.verified = true"

    var colecao = null
    try {
      colecao = app.findCollectionByNameOrId('sim_certames')
    } catch (_) {
      colecao = null
    }

    /* A coleção que existe hoje está sem campos (bug da 0021). Apagamos e
       recriamos por completo — ela não tem registros (o create nunca funcionou). */
    if (colecao) {
      try {
        app.delete(colecao)
      } catch (_) {
        // nada a fazer — a recriação abaixo cobre
      }
    }

    colecao = new Collection({
      name: 'sim_certames',
      type: 'base',
      fields: [
        { name: 'cert_id', type: 'text', required: true, max: 80 },
        { name: 'nome', type: 'text', required: true, max: 300 },
        {
          name: 'classificacao',
          type: 'select',
          required: true,
          maxSelect: 1,
          values: ['INTERESSE', 'SO_CADASTRO'],
        },
        { name: 'portal', type: 'text', max: 300 },
        { name: 'objeto', type: 'text', max: 2000 },
        { name: 'orgao', type: 'text', max: 300 },
        { name: 'municipio', type: 'text', max: 200 },
        { name: 'valor', type: 'number' },
        { name: 'sessao_em', type: 'text', max: 40 },
        { name: 'criada_em', type: 'text', max: 40 },
        { name: 'criada_por', type: 'text', max: 200 },
        { name: 'criada_por_email', type: 'text', max: 200 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_sim_certames_cert_id ON sim_certames (cert_id)'],
      listRule: regra,
      viewRule: regra,
      createRule: regra,
      updateRule: regra,
      deleteRule: regra,
    })
    app.save(colecao)
  },
  (app) => {
    try {
      var colecao = app.findCollectionByNameOrId('sim_certames')
      app.delete(colecao)
    } catch (_) {
      // já não existe — nada a fazer no rollback
    }
  },
)
