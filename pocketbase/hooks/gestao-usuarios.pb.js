/**
 * Gestão de usuários pelo MASTER (migração 0024) — rota do servidor.
 *
 * POST /backend/v1/usuarios/gestao
 *   { acao: 'listar' }
 *   { acao: 'salvar',  usuario_id, pode_ler, pode_editar, pode_cadastrar, pode_excluir }
 *   { acao: 'bloquear', usuario_id, bloqueado }
 *   { acao: 'excluir', usuario_id }
 *   { acao: 'redefinir-senha', usuario_id, nova_senha }
 *
 * v0.0.88: a ação 'listar' devolve também o campo ultimo_login (migração
 * 0025) — data/hora do último login bem-sucedido, gravada pelo hook de
 * autenticação (auth-com-verificacao.pb.js) só quando a senha confere.
 * SEGURANÇA: $apis.requireAuth() na rota E verificação de is_master AQUI
 * (nunca confiar só no frontend) — cobre TODAS as ações, inclusive a exclusão
 * (v0.0.86: a exclusão saía pelo SDK do navegador, que dependia só da
 * deleteRule da coleção; agora passa por aqui, com validação explícita).
 * O master nunca pode bloquear/excluir a si mesmo nem rebaixar as próprias
 * permissões — sem master ativo, ninguém mais gestão.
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
        /* Último login (migração 0025): devolve o campo date cru (ISO) —
           vazio = nunca logou; o HTML formata em dd/mm/aaaa hh:mm local. */
        try {
          var ult = r.get('ultimo_login')
          item['ultimo_login'] = ult ? String(ult) : ''
        } catch (_) {
          item['ultimo_login'] = ''
        }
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

    if (acao === 'excluir') {
      var alvoIdX = String(corpo['usuario_id'] || '').trim()
      if (!/^[A-Za-z0-9_-]{1,80}$/.test(alvoIdX)) {
        throw new ApiError(400, 'Usuário inválido.')
      }
      if (alvoIdX === String(mestre.id)) {
        throw new ApiError(400, 'O master não pode excluir a própria conta.')
      }
      var alvoX = null
      try {
        alvoX = e.app.findRecordById('users', alvoIdX)
      } catch (_) {
        alvoX = null
      }
      if (!alvoX) {
        throw new ApiError(404, 'Conta não encontrada (pode já ter sido excluída).')
      }
      if (alvoX.getBool('is_master')) {
        throw new ApiError(400, 'Não é possível excluir a conta de um master.')
      }
      var emailAlvoX = String(alvoX.email() || '')
      var nomeAlvoX = String(alvoX.get('name') || '')
      try {
        e.app.delete(alvoX)
      } catch (errDel) {
        console.log('[gestao-usuarios] falha ao excluir: ' + String(errDel))
        throw new ApiError(500, 'Não foi possível excluir a conta. Tente de novo.')
      }
      try {
        var aud = new Record(e.app.findCollectionByNameOrId('sim_auditoria'))
        aud.set(
          'evento_id',
          'exc_' + new Date().getTime() + '_' + Math.floor(Math.random() * 100000),
        )
        aud.set('quando', new Date().toISOString())
        aud.set('quem', String(mestre.get('name') || ''))
        aud.set('email', String(mestre.email() || ''))
        aud.set('licitacao', '—')
        aud.set('local', 'Gestão de usuários')
        aud.set('acao', 'Excluiu conta de usuário')
        aud.set('detalhe', String(nomeAlvoX) + ' <' + String(emailAlvoX) + '>')
        e.app.save(aud)
      } catch (_) {
        /* auditoria é o melhor esforço: a exclusão em si já valeu */
      }
      console.log(
        '[gestao-usuarios] excluir ok -> ' +
          emailAlvoX +
          ' (master: ' +
          String(mestre.email()) +
          ')',
      )
      e.json(200, { ok: true })
      e.next()
      return
    }

    if (acao === 'redefinir-senha') {
      var alvoIdS = String(corpo['usuario_id'] || '').trim()
      if (!/^[A-Za-z0-9_-]{1,80}$/.test(alvoIdS)) {
        throw new ApiError(400, 'Usuário inválido.')
      }
      /* v0.0.87: o master PODE redefinir a própria senha por aqui (a UI
         esconde o botão na própria linha por simplicidade, mas o servidor
         não bloqueia — decidido no pedido da funcionalidade). */
      var alvoS = null
      try {
        alvoS = e.app.findRecordById('users', alvoIdS)
      } catch (_) {
        alvoS = null
      }
      if (!alvoS) {
        throw new ApiError(404, 'Conta não encontrada (pode ter sido excluída).')
      }
      var novaSenha = String(corpo['nova_senha'] || '')
      /* mesmo padrão do cadastro (TelaLogin): mín. 8 caracteres — o
         setPassword do PocketBase exige 8+; letra e número são reforço
         acordado na especificação. */
      if (novaSenha.length < 8) {
        throw new ApiError(400, 'A nova senha deve ter no mínimo 8 caracteres.')
      }
      if (!/[A-Za-z]/.test(novaSenha) || !/[0-9]/.test(novaSenha)) {
        throw new ApiError(400, 'A nova senha deve ter letras e números.')
      }
      try {
        alvoS.setPassword(novaSenha)
      } catch (errSenha) {
        console.log('[gestao-usuarios] setPassword recusou: ' + String(errSenha))
        throw new ApiError(400, 'A nova senha não passou na validação do servidor.')
      }
      try {
        e.app.save(alvoS)
      } catch (errSaveS) {
        console.log('[gestao-usuarios] falha ao gravar nova senha: ' + String(errSaveS))
        throw new ApiError(500, 'Não foi possível gravar a nova senha. Tente de novo.')
      }
      var emailAlvoS = String(alvoS.email() || '')
      var nomeAlvoS = String(alvoS.get('name') || '')
      try {
        var audS = new Record(e.app.findCollectionByNameOrId('sim_auditoria'))
        audS.set(
          'evento_id',
          'res_' + new Date().getTime() + '_' + Math.floor(Math.random() * 100000),
        )
        audS.set('quando', new Date().toISOString())
        audS.set('quem', String(mestre.get('name') || ''))
        audS.set('email', String(mestre.email() || ''))
        audS.set('licitacao', '—')
        audS.set('local', 'Gestão de usuários')
        audS.set('acao', 'Redefiniu senha de usuário')
        /* NUNCA grava a senha — só quem teve a senha trocada */
        audS.set('detalhe', String(nomeAlvoS) + ' <' + String(emailAlvoS) + '>')
        e.app.save(audS)
      } catch (_) {
        /* auditoria é o melhor esforço: a redefinição em si já valeu */
      }
      console.log(
        '[gestao-usuarios] redefinir-senha ok -> ' +
          emailAlvoS +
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
