/**
 * Trava de domínio no cadastro: só @construtoraplanner.com.br (case-insensitive).
 * Vale também para alteração de e-mail pelo próprio usuário (onRecordUpdateRequest),
 * para ninguém trocar o e-mail por um de outro domínio depois de criada a conta.
 *
 * O PocketBase valida o formato do e-mail; aqui validamos o DOMÍNIO, que nenhuma
 * regra de coleção cobre. A mensagem volta no campo "email" do erro de validação.
 */
onRecordCreateRequest((e) => {
  var email = ''
  try {
    email = e.record.email() || ''
  } catch (err) {
    email = ''
  }
  var partes = String(email).trim().toLowerCase().split('@')
  var dominio = partes.length === 2 ? partes[1] : ''
  if (dominio === 'construtoraplanner.com.br') {
    e.next()
    return
  }
  return e.error(
    400,
    'Somente e-mails com o domínio @construtoraplanner.com.br podem se cadastrar.',
    {
      email: {
        code: 'invalid_domain',
        message: 'Use um e-mail com o domínio @construtoraplanner.com.br.',
      },
    },
  )
}, 'users')

onRecordUpdateRequest((e) => {
  var email = ''
  try {
    email = e.record.email() || ''
  } catch (err) {
    email = ''
  }
  var partes = String(email).trim().toLowerCase().split('@')
  var dominio = partes.length === 2 ? partes[1] : ''
  if (dominio === 'construtoraplanner.com.br') {
    e.next()
    return
  }
  return e.error(
    400,
    'Somente e-mails com o domínio @construtoraplanner.com.br podem se cadastrar.',
    {
      email: {
        code: 'invalid_domain',
        message: 'Use um e-mail com o domínio @construtoraplanner.com.br.',
      },
    },
  )
}, 'users')
