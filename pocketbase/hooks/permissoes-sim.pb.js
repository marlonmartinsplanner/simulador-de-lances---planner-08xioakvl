/**
 * Permissões por usuário — defesa no SERVIDOR (a UI é defesa dupla).
 *
 * Migration 0024 marca nos users: is_master, bloqueado, pode_ler, pode_editar,
 * pode_cadastrar, pode_excluir. Esta validação impede que qualquer pessoa
 * contorne a UI: gravar em sim_licitacoes, sim_certames ou sim_auditoria exige
 * estar autenticado + e-mail confirmado, NÃO bloqueado e ter a permissão da
 * operação (create → pode_cadastrar, update → pode_editar, delete →
 * pode_excluir). O master (is_master = true) passa sempre. A leitura
 * (pode_ler) é aplicada pelas regras de coleção da migration 0025.
 *
 * Convenções do projeto: todo caminho do handler termina em e.next() (sem
 * isso o cliente pendura); rejeição é throw ApiError com validationData em
 * OBJETO ÚNICO.
 */
;['sim_licitacoes', 'sim_certames', 'sim_auditoria'].forEach(function (colecao) {
  onRecordCreateRequest(function (e) {
    var auth = e.auth
    if (!auth || !auth.verified) {
      throw new ApiError(403, 'Entre com sua conta confirmada para fazer isto.', {})
    }
    if (auth.get('bloqueado') === true) {
      throw new ApiError(403, 'Sua conta está bloqueada. Fale com o administrador.', {})
    }
    if (auth.get('is_master') !== true && auth.get('pode_cadastrar') !== true) {
      throw new ApiError(403, 'Você não tem permissão para cadastrar. Fale com o administrador.', {
        permissao: 'pode_cadastrar',
      })
    }
    e.next()
  }, colecao)

  onRecordUpdateRequest(function (e) {
    var auth = e.auth
    if (!auth || !auth.verified) {
      throw new ApiError(403, 'Entre com sua conta confirmada para fazer isto.', {})
    }
    if (auth.get('bloqueado') === true) {
      throw new ApiError(403, 'Sua conta está bloqueada. Fale com o administrador.', {})
    }
    if (auth.get('is_master') !== true && auth.get('pode_editar') !== true) {
      throw new ApiError(403, 'Você não tem permissão para editar. Fale com o administrador.', {
        permissao: 'pode_editar',
      })
    }
    e.next()
  }, colecao)

  onRecordDeleteRequest(function (e) {
    var auth = e.auth
    if (!auth || !auth.verified) {
      throw new ApiError(403, 'Entre com sua conta confirmada para fazer isto.', {})
    }
    if (auth.get('bloqueado') === true) {
      throw new ApiError(403, 'Sua conta está bloqueada. Fale com o administrador.', {})
    }
    if (auth.get('is_master') !== true && auth.get('pode_excluir') !== true) {
      throw new ApiError(403, 'Você não tem permissão para excluir. Fale com o administrador.', {
        permissao: 'pode_excluir',
      })
    }
    e.next()
  }, colecao)
})
