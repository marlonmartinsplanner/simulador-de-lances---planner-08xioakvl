migrate(
  (app) => {
    const collection = new Collection({
      name: 'licitacoes',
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
        { name: 'certame', type: 'text', required: true, max: 200 },
        { name: 'orgao', type: 'text', max: 200 },
        { name: 'plataforma', type: 'text', max: 120 },
        { name: 'sessao', type: 'text', max: 120 },
        { name: 'data_sessao', type: 'text', max: 20 },
        { name: 'inicial', type: 'number', min: 0 },
        { name: 'orcamento', type: 'number', min: 0 },
        { name: 'intervalo', type: 'number', min: 0 },
        {
          name: 'tipo_intervalo',
          type: 'select',
          values: ['R$', '%'],
          maxSelect: 1,
        },
        { name: 'extra', type: 'number', min: 0 },
        { name: 'piso', type: 'number', min: 0 },
        {
          name: 'objeto',
          type: 'select',
          values: ['Obras/Serviços de Engenharia', 'Compras', 'Serviços comuns'],
          maxSelect: 1,
        },
        {
          name: 'criterio',
          type: 'select',
          values: ['Menor preço', 'Maior desconto', 'Melhor técnica'],
          maxSelect: 1,
        },
        {
          name: 'modo',
          type: 'select',
          values: ['Aberto', 'Aberto e fechado', 'Fechado e aberto'],
          maxSelect: 1,
        },
        {
          name: 'resultado',
          type: 'select',
          values: [
            'EM_ANDAMENTO',
            'VENCEDOR',
            'EM_RECURSO',
            'CONTRARRAZOES',
            'PERDIDA_RECURSO',
            'PERDIDA_HABILITACAO',
          ],
          maxSelect: 1,
        },
        {
          name: 'etapa',
          type: 'select',
          values: [
            'SESSAO',
            'HABILITACAO',
            'RECURSO',
            'CONTRARRAZOES',
            'HOMOLOGACAO',
            'CONTRATO',
            'PERDIDA',
          ],
          maxSelect: 1,
        },
        { name: 'prazo', type: 'text', max: 40 },
        { name: 'prazo_obs', type: 'text', max: 2000 },
        { name: 'rodadas_count', type: 'number', min: 0 },
        { name: 'travadas', type: 'number', min: 0 },
        { name: 'menor_nosso', type: 'number', min: 0 },
        { name: 'menor_concorrente', type: 'number', min: 0 },
        { name: 'desc_final', type: 'number' },
        { name: 'valor_fechado', type: 'number', min: 0 },
        { name: 'arquivada_em', type: 'date' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX `idx_licitacoes_user` ON `licitacoes` (`user_id`)',
        'CREATE INDEX `idx_licitacoes_arquivada` ON `licitacoes` (`arquivada_em`)',
      ],
    })
    app.save(collection)
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('licitacoes')
    app.delete(collection)
  },
)
