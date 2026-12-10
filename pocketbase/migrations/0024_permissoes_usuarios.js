/// <reference path="../pb_data/types.d.ts" />

/* Migração 0024 — PERMISSÕES POR USUÁRIO (controladas pelo usuário master).
 *
 * - Campos novos na coleção users: pode_ler, pode_editar, pode_cadastrar,
 *   pode_excluir (bool), bloqueado (bool) e is_master (bool).
 *   Backfill: TODO usuário existente fica com pode_* = true e bloqueado = false
 *   (ex.: Katlen continua com tudo até o master restringir).
 *   marlon_martins@construtoraplanner.com.br vira is_master = true (idempotente).
 * - Regras das coleções compartilhadas sim_licitacoes / sim_auditoria /
 *   sim_certames passam a respeitar CAPACIDADE (não dono — o compartilhamento
 *   ERP permanece: todos veem os registros de todos):
 *     LER        → listRule/viewRule
 *     CADASTRAR  → createRule
 *     EDITAR     → updateRule
 *     EXCLUIR    → deleteRule
 *   Padrão: autenticado + verificado + não bloqueado + (permissão OU master).
 * - users: só o master lista/vê/edita/exclui contas. O próprio usuário NÃO
 *   edita as próprias permissões (quem define é o master). createRule (domínio)
 *   fica como está; defaults dos campos novos no cadastro ficam no hook
 *   defaults-usuarios.pb.js (bool sem default no schema).
 *
 * NUNCA edita migrações antigas (0012/0013/0019/0023 intocadas).
 */
migrate(
  (app) => {
    // 1) Campos novos (idempotente: só acrescenta o que não existe).
    const users = app.findCollectionByNameOrId('users')
    const nomes = [
      'pode_ler',
      'pode_editar',
      'pode_cadastrar',
      'pode_excluir',
      'bloqueado',
      'is_master',
    ]
    const existentes = Object.create(null)
    for (let i = 0; i < users.fields.length; i++) {
      existentes[users.fields[i].name] = true
    }
    nomes.forEach((n) => {
      if (!existentes[n]) users.fields.add(new BoolField({ name: n }))
    })
    app.save(users)

    // 2) Backfill de TODOS os usuários existentes: permissões totais.
    const registros = app.findRecordsByFilter('users', 'id != ""', '-created', 1000, 0)
    registros.forEach((r) => {
      r.set('pode_ler', true)
      r.set('pode_editar', true)
      r.set('pode_cadastrar', true)
      r.set('pode_excluir', true)
      r.set('bloqueado', false)
      if (!r.getBool('is_master')) r.set('is_master', false)
      app.save(r)
    })

    // 3) Master: marlon_martins@ (idempotente — só reforça os campos).
    let marlon = null
    try {
      marlon = app.findAuthRecordByEmail('users', 'marlon_martins@construtoraplanner.com.br')
    } catch (_) {
      marlon = null
    }
    if (marlon) {
      marlon.set('is_master', true)
      marlon.set('pode_ler', true)
      marlon.set('pode_editar', true)
      marlon.set('pode_cadastrar', true)
      marlon.set('pode_excluir', true)
      marlon.set('bloqueado', false)
      app.save(marlon)
      console.log('[0024] master marcado: marlon_martins@construtoraplanner.com.br')
    }

    // 4) Regras de CAPACIDADE nas coleções compartilhadas (compartilhamento
    //    ERP preservado — sem filtro de dono).
    const base =
      "@request.auth.id != '' && @request.auth.verified = true && @request.auth.bloqueado != true"

    const aplica = (colecao) => {
      colecao.listRule =
        base + ' && (@request.auth.pode_ler = true || @request.auth.is_master = true)'
      colecao.viewRule =
        base + ' && (@request.auth.pode_ler = true || @request.auth.is_master = true)'
      colecao.createRule =
        base + ' && (@request.auth.pode_cadastrar = true || @request.auth.is_master = true)'
      colecao.updateRule =
        base + ' && (@request.auth.pode_editar = true || @request.auth.is_master = true)'
      colecao.deleteRule =
        base + ' && (@request.auth.pode_excluir = true || @request.auth.is_master = true)'
      app.save(colecao)
    }
    aplica(app.findCollectionByNameOrId('sim_licitacoes'))
    aplica(app.findCollectionByNameOrId('sim_auditoria'))
    aplica(app.findCollectionByNameOrId('sim_certames'))

    // 5) users: só o master gerencia contas (lista/ver/editar/excluir).
    const regraMaster = "@request.auth.id != '' && @request.auth.is_master = true"
    const users2 = app.findCollectionByNameOrId('users')
    users2.listRule = regraMaster
    users2.viewRule = regraMaster
    users2.updateRule = regraMaster
    users2.deleteRule = regraMaster
    app.save(users2)
  },
  (app) => {
    // Rollback: volta às regras da 0019/0023 e remove os campos novos.
    const regra = "@request.auth.id != '' && @request.auth.verified = true"
    const restaura = (nome) => {
      const c = app.findCollectionByNameOrId(nome)
      c.listRule = regra
      c.viewRule = regra
      c.createRule = regra
      c.updateRule = regra
      c.deleteRule = regra
      app.save(c)
    }
    restaura('sim_licitacoes')
    restaura('sim_auditoria')
    restaura('sim_certames')

    const users = app.findCollectionByNameOrId('users')
    const regraMaster = "@request.auth.id != '' && @request.auth.is_master = true"
    users.listRule = regraMaster
    users.viewRule = regraMaster
    users.updateRule = regraMaster
    users.deleteRule = regraMaster
    ;[
      'pode_ler',
      'pode_editar',
      'pode_cadastrar',
      'pode_excluir',
      'bloqueado',
      'is_master',
    ].forEach((n) => {
      try {
        users.fields.removeByName(n)
      } catch (_) {
        // campo já ausente
      }
    })
    app.save(users)
  },
)
