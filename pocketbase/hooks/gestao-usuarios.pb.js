/**
 * Gestão de usuários pelo MASTER (migração 0024) — rota do servidor.
 *
 * POST /backend/v1/usuarios/gestao
 *   { acao: 'listar' }
 *   { acao: 'salvar',  usuario_id, pode_ler, pode_editar, pode_cadastrar, pode_excluir }
 *   { acao: 'bloquear', usuario_id, bloqueado }
 *
 * SEGURANÇA: $apis.requireAuth() na rota E verificação de is_master AQUI
 * (nunca confiar só no frontend). O master nunca pode bloquear/excluir a si
 * mesmo nem rebaixar as próprias permissões — sem master ativo, ninguém mais
 * gestão. Exclusão de conta é feita pelo próprio SDK (users.delete) — a regra
 * deleteRule da coleção já exige master; aqui só garantimos o listar/salvar/
 * bloquear com validação estrita.
 *
 * Erros: throw ApiError (nunca return); sucesso termina em e.json() + e.next()
 * — handler sem e.next() faz o PocketBase nunca escrever a resposta.
 */

routerAdd(
  'POST',
  '/backend/v1/usuarios/gestao',
  (e) => {
    var mestre = null
    try {
      mestre = e.auth
    } catch (_) {
      mestre = null
    }
    if (!mestre) {
      throw new ApiError(401, 'É preciso estar logado.')
    }
    var ehMaster = false
    try {
      ehMaster = mestre.getBool('is_master')
    } catch (_) {
      ehMaster = false
    }
    if (!ehMaster) {
      console.log('[gestao-usuarios] recusado (não é master): ' + String(mestre.email()))
      throw new ApiError(403, 'Somente o usuário master pode gerenciar contas.')
    }

    var corpo = {}
    try {
      corpo = e.requestInfo().body || {}
    } catch (_) {
      corpo = {}
    }
    var acao = String(corpo['acao'] || '')

    if (acao === 'listar') {
      var registros = []
      try {
        registros = e.app.findRecordsByFilter('users', 'id != ""', '-created', 500, 0)
      } catch (_) {
        registros = []
      }
      var usuarios = []
      for (var i = 0; i < registros.length; i++) {
        var r = registros[i]
        var item = Object.create(null)
        item['id'] = String(r.id)
        item['nome'] = String(r.get('name') || '')
        item['email'] = String(r.email() || '')
        item['verificado'] = r.getBool('verified')
        item['is_master'] = r.getBool('is_master')
        item['bloqueado'] = r.getBool('bloqueado')
        item['pode_ler'] = r.getBool('pode_ler')
        item['pode_editar'] = r.getBool('pode_editar')
        item['pode_cadastrar'] = r.getBool('pode_cadastrar')
        item['pode_excluir'] = r.getBool('pode_excluir')
        usuarios.push(item)
      }
      console.log('[gestao-usuarios] listar: ' + usuarios.length + ' contas (master ok)')
      e.json(200, { usuarios: usuarios })
      e.next()
      return
    }

    if (acao === 'salvar' || acao === 'bloquear') {
      var alvoId = String(corpo['usuario_id'] || '').trim()
      if (!/^[A-Za-z0-9_-]{1,80}$/.test(alvoId)) {
        throw new ApiError(400, 'Usuário inválido.')
      }
      if (alvoId === String(mestre.id)) {
        throw new ApiError(
          400,
          'O master não pode alterar as próprias permissões nem bloquear a si mesmo.',
        )
      }
      var alvo = null
      try {
        alvo = e.app.findRecordById('users', alvoId)
      } catch (_) {
        alvo = null
      }
      if (!alvo) {
        throw new ApiError(404, 'Conta não encontrada (pode ter sido excluída).')
      }

      if (acao === 'salvar') {
        // Nunca deixa o master tirar o pode_ler de si mesmo (já bloqueado acima);
        // para outros, aplica exatamente o que veio — mas SEMPRE true para o alvo
        // master (o master de outro master não é rebaixado).
        if (!alvo.getBool('is_master')) {
          alvo.set('pode_ler', !!corpo['pode_ler'])
          alvo.set('pode_editar', !!corpo['pode_editar'])
          alvo.set('pode_cadastrar', !!corpo['pode_cadastrar'])
          alvo.set('pode_excluir', !!corpo['pode_excluir'])
        }
      } else {
        alvo.set('bloqueado', !!corpo['bloqueado'])
      }

      try {
        e.app.save(alvo)
      } catch (errSave) {
        console.log('[gestao-usuarios] falha ao salvar: ' + String(errSave))
        throw new ApiError(500, 'Não foi possível gravar no servidor. Tente de novo.')
      }
      console.log(
        '[gestao-usuarios] ' +
          acao +
          ' ok -> ' +
          String(alvo.email()) +
          ' (master: ' +
          String(mestre.email()) +
          ')',
      )
      e.json(200, { ok: true })
      e.next()
      return
    }

    throw new ApiError(400, 'Ação desconhecida.')
  },
  $apis.requireAuth(),
)
