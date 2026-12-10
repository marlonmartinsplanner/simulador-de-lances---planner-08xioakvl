/**
 * Permissões e defaults dos usuários (migração 0024).
 *
 * - onRecordCreateRequest (users): TODA conta nova nasce com
 *   pode_ler/pode_editar/pode_cadastrar/pode_excluir = true e bloqueado =
 *   false (o schema bool não tem default confiável no JSVM — o backfill da
 *   migração só atinge contas existentes; este hook cobre as futuras).
 *   is_master nunca é aceito do corpo: só migração/painel marca master.
 *
 * IMPORTANTE: e.next() UMA vez, no fim do caminho de sucesso — handler sem
 * e.next() faz o PocketBase nunca escrever a resposta (cliente pendurado).
 */

onRecordCreateRequest((e) => {
  try {
    e.record.set('is_master', false)
    e.record.set('bloqueado', false)
    e.record.set('pode_ler', true)
    e.record.set('pode_editar', true)
    e.record.set('pode_cadastrar', true)
    e.record.set('pode_excluir', true)
  } catch (err) {
    console.log('[defaults-users] falha ao aplicar defaults: ' + String(err))
  }
  e.next()
}, 'users')
