import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

export function extractFieldErrors(error: unknown): FieldErrors {
  if (!(error instanceof ClientResponseError)) return {}
  const data = error.response?.data
  if (!data || typeof data !== 'object') return {}
  const errors: FieldErrors = {}
  for (const [field, detail] of Object.entries(data)) {
    if (
      detail &&
      typeof detail === 'object' &&
      'message' in detail &&
      typeof (detail as { message: unknown }).message === 'string'
    ) {
      errors[field] = (detail as { message: string }).message
    }
  }
  return errors
}

/**
 * TRUE apenas quando a requisição NÃO recebeu resposta HTTP do servidor:
 * rede caída, DNS, timeout ou fetch rejeitado antes de qualquer resposta —
 * os únicos casos em que o aviso "Não foi possível conectar ao servidor"
 * é verdade. Qualquer ClientResponseError com status > 0 é uma RESPOSTA do
 * servidor (mesmo 400/500) e NUNCA deve virar aviso de conexão.
 */
export function ehFalhaRede(error: unknown): boolean {
  // ClientResponseError com status > 0 = o SERVIDOR RESPONDEU (mesmo 400/401/403/500):
  // NUNCA é falha de rede, por mais parecida que a mensagem pareça.
  if (error instanceof ClientResponseError) return error.status === 0
  if (!(error instanceof Error)) return false
  // AbortError de timeout: a requisição foi cancelada sem resposta.
  if (error.name === 'AbortError') return true
  // TypeError SÓ conta como rede quando a mensagem é a do fetch rejeitado
  // ("Failed to fetch", "NetworkError when attempting to fetch resource",
  // "Load failed" — Safari). Um TypeError qualquer (bug de código, valor
  // undefined chamando função…) NÃO é falha de rede e não deve virar aviso
  // de conexão com o servidor no ar.
  if (error.name !== 'TypeError') return false
  return /failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(
    error.message,
  )
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'An unexpected error occurred.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  return msgs.length > 0 ? msgs.join(' ') : error.message || 'An unexpected error occurred.'
}
