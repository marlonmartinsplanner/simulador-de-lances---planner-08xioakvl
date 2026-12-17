/**
 * 1733000004 — sim_ata_anexos: campo `tamanho` (bytes do arquivo).
 *
 * Corretiva imediata da 1733000003, criada no MESMO run: a lista de anexos do
 * modal precisa mostrar o tamanho do arquivo e o campo não tinha entrado.
 * A 1733000003 ainda não tem nenhum registro (coleção recém-criada), então a
 * corretiva só acrescenta o campo — nenhum dado é tocado.
 */
migrate(
  (app) => {
    const collection = app.findCollectionByNameOrId('sim_ata_anexos')
    if (collection.fields.getByName('tamanho')) return
    collection.fields.add(new NumberField({ name: 'tamanho', onlyInt: true }))
    app.save(collection)
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('sim_ata_anexos')
    const f = collection.fields.getByName('tamanho')
    if (f) {
      collection.fields.removeByName('tamanho')
      app.save(collection)
    }
  },
)
