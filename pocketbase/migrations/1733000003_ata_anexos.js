/**
 * 1733000003 — Anexos da ata (sim_ata_anexos).
 *
 * Coleção nova no mesmo padrão de compartilhamento de sim_licitacoes/
 * sim_auditoria/sim_certames: sem filtro de dono — todos os usuários da
 * equipe veem os anexos da ata de qualquer licitação (são conteúdo da ata),
 * com as permissões granulares do usuário (pode_ler/pode_editar/
 * pode_cadastrar/pode_excluir) ou is_master decidindo o que pode fazer.
 *
 * Campos: lic_id (id interno da licitação no HTML, texto), arquivo (file,
 * max 10 MB, mimeTypes da lista aceita), quem/email (quem anexou) e
 * anexado_em (data de anexo, para o documento da ata).
 *
 * Regras por string literal (não usar @request.data.*, já aposentado);
 * upload/leitura exigem auth + verified + não bloqueado, como nas demais
 * coleções sim_*.
 */
migrate(
  (app) => {
    if (app.hasTable('sim_ata_anexos')) return
    const collection = new Collection({
      name: 'sim_ata_anexos',
      type: 'base',
      listRule:
        "@request.auth.id != '' && @request.auth.verified = true && @request.auth.bloqueado != true && (@request.auth.pode_ler = true || @request.auth.is_master = true)",
      viewRule:
        "@request.auth.id != '' && @request.auth.verified = true && @request.auth.bloqueado != true && (@request.auth.pode_ler = true || @request.auth.is_master = true)",
      createRule:
        "@request.auth.id != '' && @request.auth.verified = true && @request.auth.bloqueado != true && (@request.auth.pode_editar = true || @request.auth.is_master = true)",
      updateRule: null,
      deleteRule:
        "@request.auth.id != '' && @request.auth.verified = true && @request.auth.bloqueado != true && (@request.auth.pode_excluir = true || @request.auth.is_master = true)",
      fields: [
        { name: 'lic_id', type: 'text', required: true, min: 1, max: 80 },
        {
          name: 'arquivo',
          type: 'file',
          required: true,
          maxSelect: 1,
          maxSize: 10485760,
          mimeTypes: [
            'application/pdf',
            'image/png',
            'image/jpeg',
            'image/webp',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'text/csv',
            'text/plain',
          ],
        },
        { name: 'quem', type: 'text', max: 200 },
        { name: 'email', type: 'text', max: 200 },
        { name: 'anexado_em', type: 'text', max: 40 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_sim_ata_anexos_lic_id ON sim_ata_anexos (lic_id)'],
    })
    app.save(collection)
  },
  (app) => {
    try {
      const collection = app.findCollectionByNameOrId('sim_ata_anexos')
      app.delete(collection)
    } catch (_) {}
  },
)
