/**
 * PROVA E2E DO MULTICOMPARTILHAMENTO — TEMPORÁRIO (remover antes do commit).
 *
 * Rota GET /backend/v1/prova-e2e-multicompartilhamento: cria dois usuários de
 * teste do domínio (usuário A e B), faz login com cada um e executa o MESMO
 * fluxo que o simulador executa no navegador contra a API PocketBase:
 *   A cria licitação → A edita → B lista (vê a do A) → B carrega → B exclui
 *   → cada passo grava evento em sim_auditoria com NOME e e-mail do autor.
 * Ao final apaga os registros de teste e os dois usuários, e devolve o
 * resultado de cada passo para o log (stream hooks). Sem efeito se nada falhar
 * no meio: cada passo é independente e os recursos de teste são sempre apagados.
 *
 * Convenções do projeto: handler termina com e.next() exatamente uma vez;
 * rejeição = throw new ApiError(...); $http.send recebe body como STRING.
 */
routerAdd('GET', '/backend/v1/prova-e2e-multicompartilhamento', (e) => {
  const resultado = []
  const marca = 'prova-e2e-' + Date.now()
  const suHeaders = { Authorization: $os.getenv('PB_SUPERUSER_TOKEN') }

  const passo = (nome, ok, extra) => {
    resultado.push(nome + ': ' + (ok ? 'OK' : 'FALHOU ' + (extra || '')))
    return ok
  }

  try {
    const base = $os.getenv('PB_INSTANCE_URL') || 'http://127.0.0.1:8090'

    // 1) usuários de teste (cria se não existir)
    const usr = (email, nome, senha) => {
      try {
        return app.findAuthRecordByEmail('users', email)
      } catch (_) {
        const c = new Record(app.findCollectionByNameOrId('users'))
        c.set('email', email)
        c.set('name', nome)
        c.set('password', senha)
        c.set('verified', true)
        app.save(c)
        return c
      }
    }
    const userA = usr('qa.a@construtoraplanner.com.br', 'Usuário A (QA)', 'ProvaQa!2026')
    const userB = usr('qa.b@construtoraplanner.com.br', 'Usuário B (QA)', 'ProvaQa!2026')
    passo('usuarios de teste prontos', !!userA && !!userB)

    // 2) login de cada um (mesma chamada que o frontend faz)
    const login = (email, senha) => {
      const r = $http.send({
        url: base + '/api/collections/users/auth-with-password',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identity: email, password: senha }),
      })
      if (r.statusCode >= 300 || !r.json || !r.json.token) {
        throw new Error('login ' + email + ' -> ' + r.statusCode + ' ' + r.raw)
      }
      return { token: r.json.token, id: r.json.record.id }
    }
    const A = login('qa.a@construtoraplanner.com.br', 'ProvaQa!2026')
    const B = login('qa.b@construtoraplanner.com.br', 'ProvaQa!2026')
    passo('login A e B (200 + token)', !!A.token && !!B.token)

    const aut = (t) => ({ Authorization: t, 'Content-Type': 'application/json' })

    // 3) A cria licitação (POST sim_licitacoes)
    const licId = 'prova-e2e-' + marca
    const rCriar = $http.send({
      url: base + '/api/collections/sim_licitacoes/records',
      method: 'POST',
      headers: aut(A.token),
      body: JSON.stringify({
        lic_id: licId,
        nome: 'Licitação prova E2E',
        snapshot: JSON.stringify({ certame: 'PROVA-E2E', rodadas: [{ teste: 1 }] }),
        criada_em: new Date().toISOString(),
        criada_por: 'Usuário A (QA)',
        criada_por_email: 'qa.a@construtoraplanner.com.br',
      }),
    })
    if (rCriar.statusCode >= 300)
      throw new Error('criar -> ' + rCriar.statusCode + ' ' + rCriar.raw)
    const regCriado = rCriar.json
    passo('A criou licitação (POST 200)', !!regCriado.id)

    // 4) A edita (PATCH)
    const rEditar = $http.send({
      url: base + '/api/collections/sim_licitacoes/records/' + regCriado.id,
      method: 'PATCH',
      headers: aut(A.token),
      body: JSON.stringify({ nome: 'Licitação prova E2E (editada)' }),
    })
    passo('A editou licitação (PATCH 200)', rEditar.statusCode < 300)

    // 5) B lista e VÊ a licitação do A (compartilhamento total)
    const rLista = $http.send({
      url: base + '/api/collections/sim_licitacoes/records?perPage=200',
      method: 'GET',
      headers: aut(B.token),
    })
    const itens = (rLista.json && rLista.json.items) || []
    const vistaPeloB = itens.some((x) => x.lic_id === licId && x.criada_por === 'Usuário A (QA)')
    passo('B vê a licitação do A na lista', vistaPeloB, JSON.stringify(itens.length))

    // 6) B carrega (view) e B edita
    const rVer = $http.send({
      url: base + '/api/collections/sim_licitacoes/records/' + regCriado.id,
      method: 'GET',
      headers: aut(B.token),
    })
    passo('B carregou a licitação do A (view 200)', rVer.statusCode < 300)
    const rBEdita = $http.send({
      url: base + '/api/collections/sim_licitacoes/records/' + regCriado.id,
      method: 'PATCH',
      headers: aut(B.token),
      body: JSON.stringify({ nome: 'Licitação prova E2E (editada por B)' }),
    })
    passo('B editou a licitação do A (PATCH 200)', rBEdita.statusCode < 300)

    // 7) auditoria com autoria: um evento por ação, com NOME e e-mail
    const eventos = [
      ['Usuário A (QA)', 'qa.a@construtoraplanner.com.br', 'criar licitação'],
      ['Usuário A (QA)', 'qa.a@construtoraplanner.com.br', 'editar/salvar licitação'],
      ['Usuário B (QA)', 'qa.b@construtoraplanner.com.br', 'carregar licitação'],
      ['Usuário B (QA)', 'qa.b@construtoraplanner.com.br', 'excluir licitação'],
    ]
    let okAud = true
    eventos.forEach(([quem, email, acao]) => {
      const rAud = $http.send({
        url: base + '/api/collections/sim_auditoria/records',
        method: 'POST',
        headers: aut(quem.indexOf('B') > -1 ? B.token : A.token),
        body: JSON.stringify({
          evento_id: marca + '-' + acao.replace(/\W+/g, '-'),
          quando: new Date().toISOString(),
          quem: quem,
          email: email,
          licitacao: 'Licitação prova E2E',
          local: 'simulador',
          acao: acao,
          detalhe: 'prova E2E multicompartilhamento',
        }),
      })
      if (rAud.statusCode >= 300) {
        okAud = false
        resultado.push('auditoria (' + acao + '): ' + rAud.statusCode + ' ' + rAud.raw)
      }
    })
    passo('eventos de auditoria gravados com autoria', okAud)

    // 8) B lê a auditoria (todos veem todos os eventos) e B exclui a licitação
    const rAudLista = $http.send({
      url: base + '/api/collections/sim_auditoria/records?perPage=50',
      method: 'GET',
      headers: aut(B.token),
    })
    const auds = (rAudLista.json && rAudLista.json.items) || []
    passo(
      'B vê eventos de auditoria com nome do autor',
      auds.some((x) => x.quem === 'Usuário A (QA)') &&
        auds.some((x) => x.quem === 'Usuário B (QA)'),
    )
    const rDel = $http.send({
      url: base + '/api/collections/sim_licitacoes/records/' + regCriado.id,
      method: 'DELETE',
      headers: aut(B.token),
    })
    passo('B excluiu a licitação do A (DELETE 204)', rDel.statusCode < 300)

    // 9) limpeza: registros de teste e os dois usuários
    const apagarAuds = () => {
      const rl = $http.send({
        url:
          base +
          '/api/collections/sim_auditoria/records?perPage=100&filter=' +
          encodeURIComponent("evento_id~'" + marca + "'"),
        method: 'GET',
        headers: suHeaders,
      })
      ;((rl.json && rl.json.items) || []).forEach((x) => {
        $http.send({
          url: base + '/api/collections/sim_auditoria/records/' + x.id,
          method: 'DELETE',
          headers: suHeaders,
        })
      })
    }
    apagarAuds()
    const apagarUser = (id) => {
      $http.send({
        url: base + '/api/collections/users/records/' + id,
        method: 'DELETE',
        headers: suHeaders,
      })
    }
    apagarUser(A.id)
    apagarUser(B.id)
    resultado.push('limpeza: registros e usuários de teste apagados')
  } catch (err) {
    resultado.push('ERRO: ' + (err && err.message ? err.message : String(err)))
  }

  console.log('=== PROVA E2E MULTICOMPARTILHAMENTO ===')
  resultado.forEach((l) => console.log('[prova-e2e] ' + l))
  e.json(200, {
    ok: resultado.every((l) => l.indexOf('FALHOU') < 0 && l.indexOf('ERRO') < 0),
    resultado,
  })
  e.next() // exatamente uma vez: sem isso a resposta pende
})
