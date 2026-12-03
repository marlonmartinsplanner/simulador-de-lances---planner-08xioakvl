migrate(
  (app) => {
    const collection = new Collection({
      name: 'parametros',
      type: 'base',
      listRule: "@request.auth.id != '' && user_id = @request.auth.id",
      viewRule: "@request.auth.id != '' && user_id = @request.auth.id",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != '' && user_id = @request.auth.id",
      deleteRule: "@request.auth.id != '' && user_id = @request.auth.id",
      fields: [
        {
          name: 'user_id',
          type: 'relation',
          required: true,
          collectionId: '_pb_users_auth_',
          cascadeDelete: true,
          maxSelect: 1,
        },
        // meta de contratos efetivados no ano
        { name: 'meta_contratos', type: 'number', min: 0 },
        { name: 'meta_taxa', type: 'number', min: 0 },
        { name: 'responsavel', type: 'text', max: 120 },
        // realizado mensal lançado à mão (mês a mês, segundo o painel da empresa)
        { name: 'realizado_mensal', type: 'json', maxSize: 20000 },
        // cronômetros personalizados: [{id,nome,min,seg,aviso}]
        { name: 'cronometros', type: 'json', maxSize: 20000 },
        { name: 'cronometro_som', type: 'bool' },
        { name: 'checks', type: 'json', maxSize: 20000 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX `idx_parametros_user` ON `parametros` (`user_id`)'],
    })
    app.save(collection)
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('parametros')
    app.delete(collection)
  },
)
