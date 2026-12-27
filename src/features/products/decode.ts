// Lecture d'un code : d'abord les barres, sinon les chiffres imprimés dessous.
type Detector = { detect: (source: HTMLCanvasElement) => Promise<{ rawValue: string }[]> }
type DetectorClass = { new (o: { formats: string[] }): Detector; getSupportedFormats: () => Promise<string[]> }

const formats = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39']

/** Lecteur natif du téléphone (rapide) si disponible, sinon ZXing chargé à la demande. */
export async function barReader(): Promise<(canvas: HTMLCanvasElement) => Promise<string | null>> {
  const Native = (window as unknown as { BarcodeDetector?: DetectorClass }).BarcodeDetector
  if (Native && (await Native.getSupportedFormats().catch((): string[] => [])).includes('ean_13')) {
    const detector = new Native({ formats })
    return async (canvas) => (await detector.detect(canvas))[0]?.rawValue ?? null
  }
  const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')])
  const reader = new BrowserMultiFormatReader(new Map<number, unknown>([
    [DecodeHintType.TRY_HARDER, true],
    [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.CODE_128, BarcodeFormat.CODE_39]],
  ]))
  return async (canvas) => {
    try { return reader.decodeFromCanvas(canvas).getText() } catch { return null }
  }
}

/** Vérifie la clé de contrôle EAN-8, UPC-A ou EAN-13 : écarte les chiffres mal lus. */
function validEan(code: string) {
  if (![8, 12, 13].includes(code.length)) return false
  const sum = [...code].reverse().reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0)
  return sum % 10 === 0
}

export async function digitReader() {
  const { createWorker, PSM } = await import('tesseract.js')
  const worker = await createWorker('eng')
  await worker.setParameters({ tessedit_char_whitelist: '0123456789', tessedit_pageseg_mode: PSM.SPARSE_TEXT })
  return {
    async read(canvas: HTMLCanvasElement) {
      const { data } = await worker.recognize(canvas)
      // Les chiffres d'un EAN sont imprimés en groupes séparés par des espaces.
      return data.text.split('\n').map((line) => line.replace(/\D/g, '')).find(validEan) ?? null
    },
    stop: () => void worker.terminate(),
  }
}
