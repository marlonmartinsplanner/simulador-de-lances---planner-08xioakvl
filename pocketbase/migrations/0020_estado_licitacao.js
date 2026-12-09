/* Migração 0020 — estado compartilhado por licitação (multicompartilhamento ERP).
   Adiciona o campo JSON `estado` em sim_licitacoes, onde o simulador guarda o
   CONTEÚDO completo das abas por licitação (checklist marcado, dados do edital,
   parâmetros e etapa atual). É esse campo que faz dois usuários abrirem a mesma
   licitação e verem exatamente os mesmos dados, em vez de cada um ver o que
   está no próprio navegador. Idempotente: se o campo já existir, não faz nada. */
migrate(
  (app) => {
    const colecao = app.findCollectionByNameOrId('sim_licitacoes')
    if (!colecao.fields.getByName('estado')) {
      colecao.fields.add(
        new Field({
          name: 'estado',
          type: 'json',
          maxSize: 5000000,
        }),
      )
      app.save(colecao)
    }
  },
  (app) => {
    const colecao = app.findCollectionByNameOrId('sim_licitacoes')
    if (colecao.fields.getByName('estado')) {
      colecao.fields.removeByName('estado')
      app.save(colecao)
    }
  },
)
