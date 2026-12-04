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
  if (error instanceof ClientResponseError) return error.status === 0
  // Erros que não vieram do cliente PocketBase: TypeError do fetch (rede/DNS)
  // ou AbortError de timeout também significam ausência de resposta HTTP.
  if (error instanceof Error) {
    return error.name === 'AbortError' || error.name === 'TypeError'
  }
  return false
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'An unexpected error occurred.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  return msgs.length > 0 ? msgs.join(' ') : error.message || 'An unexpected error occurred.'
}
