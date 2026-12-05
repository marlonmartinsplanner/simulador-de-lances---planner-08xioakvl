/**
 * Recria o espelho compartilhado do Simulador (multicompartilhamento), de forma
 * ADITIVA e idempotente: a 0015 removeu sim_licitacoes/sim_auditoria; esta
 * migração volta a criá-las apenas se não existirem.
 *
 * - sim_licitacoes: licitações salvas visíveis a todos os usuários autenticados.
 * - sim_auditoria: eventos com autor (quem / e-mail), ação e detalhe.
 *
 * Regras: só usuários autenticados leem/escrevem; não autenticado não acessa.
 * Nunca edita migrações existentes nem coleções de outras funções.
 */
migrate(
  (app) => {
    const existe = (nome) => {
      try {
        app.findCollectionByNameOrId(nome)
        return true
      } catch (_) {
        return false
      }
    }

    if (!existe('sim_licitacoes')) {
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
    }

    if (!existe('sim_auditoria')) {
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
    }
  },
  (app) => {
    // Rollback intencionalmente vazio: a migração 0015 já remove essas coleções
    // e apagar aqui poderia destruir dados compartilhados em uso.
  },
)
