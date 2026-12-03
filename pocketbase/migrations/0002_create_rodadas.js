migrate(
  (app) => {
    const licitacoesId = app.findCollectionByNameOrId('licitacoes').id

    const collection = new Collection({
      name: 'rodadas',
      type: 'base',
      listRule: "@request.auth.id != '' && licitacao_id.user_id = @request.auth.id",
      viewRule: "@request.auth.id != '' && licitacao_id.user_id = @request.auth.id",
      createRule: "@request.auth.id != '' && licitacao_id.user_id = @request.auth.id",
      updateRule: "@request.auth.id != '' && licitacao_id.user_id = @request.auth.id",
      deleteRule: "@request.auth.id != '' && licitacao_id.user_id = @request.auth.id",
      fields: [
        {
          name: 'licitacao_id',
          type: 'relation',
          required: true,
          collectionId: licitacoesId,
          cascadeDelete: true,
          maxSelect: 1,
        },
        { name: 'numero', type: 'number', required: true, onlyInt: true, min: 1 },
        { name: 'concorrente', type: 'number', min: 0 },
        { name: 'valor_obra', type: 'number', min: 0 },
        { name: 'nosso_lance', type: 'number', min: 0 },
        { name: 'reducao', type: 'number' },
        { name: 'desc_concorrente', type: 'number' },
        { name: 'nosso_desconto', type: 'number' },
        { name: 'folga_piso', type: 'number' },
        { name: 'codigo', type: 'text', max: 20 },
        { name: 'alerta', type: 'text', max: 200 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX `idx_rodadas_licitacao` ON `rodadas` (`licitacao_id`, `numero`)'],
    })
    app.save(collection)
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('rodadas')
    app.delete(collection)
  },
)
