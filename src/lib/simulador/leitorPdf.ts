// Leitor de PDF para a aba Certames: extrai o texto do edital no cliente.
// pdf.js carrega por CDN dentro do HTML (mesma via da aba Edital); aqui
// centralizamos o acesso para a ponte React (certames.ts).
export interface TextoExtraido {
  texto: string
  paginas: number
}

interface PdfWindow extends Window {
  pdfjsLib?: {
    GlobalWorkerOptions: { workerSrc: string }
    getDocument: (src: { data: ArrayBuffer } | string) => {
      promise: Promise<{
        numPages: number
        getPage: (n: number) => Promise<{
          getTextContent: () => Promise<{ items: Array<{ str?: string }> }>
        }>
      }>
    }
  }
}

const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174'

export async function extrairTextoPdf(
  arquivo: File,
  janela: Window | null | undefined,
): Promise<TextoExtraido> {
  const w = janela as PdfWindow | null | undefined
  if (!w) throw new Error('Janela do simulador não disponível.')

  // Carrega pdf.js na janela do iframe (mesma via da aba Edital) se faltar.
  if (!w.pdfjsLib) {
    await new Promise<void>((resolve, reject) => {
      const doc = w.document
      const legacy = doc.createElement('script')
      legacy.src = `${CDN}/pdf.min.js`
      legacy.onload = () => {
        const lib = (w as PdfWindow).pdfjsLib
        if (lib) lib.GlobalWorkerOptions.workerSrc = `${CDN}/pdf.worker.min.js`
        resolve()
      }
      legacy.onerror = () => reject(new Error('Falha ao carregar o leitor de PDF.'))
      doc.head.appendChild(legacy)
    })
  }
  const lib = w.pdfjsLib
  if (!lib) throw new Error('Leitor de PDF indisponível neste navegador.')

  const buffer = await arquivo.arrayBuffer()
  const pdf = await lib.getDocument({ data: buffer }).promise
  const partes: string[] = []
  const MAX_PAGINAS = 80
  const total = Math.min(pdf.numPages, MAX_PAGINAS)
  for (let n = 1; n <= total; n++) {
    const pagina = await pdf.getPage(n)
    const conteudo = await pagina.getTextContent()
    const linha = conteudo.items
      .map((item) => (typeof item.str === 'string' ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (linha) partes.push(linha)
  }
  const texto = partes.join('\n').trim()
  if (!texto) {
    throw new Error(
      'Não foi possível extrair texto deste PDF (provavelmente é escaneado/imagem). Cole o texto manualmente ou use um PDF com texto.',
    )
  }
  return { texto: texto.slice(0, 150000), paginas: pdf.numPages }
}
