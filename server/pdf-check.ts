import { workerData, parentPort } from 'node:worker_threads'
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFStream, type PDFObject } from 'pdf-lib'

const disallowed = new Set([
  'JS',
  'JavaScript',
  'Launch',
  'EmbeddedFile',
  'EmbeddedFiles',
  'FileAttachment',
  'RichMedia',
  'XFA',
  'SubmitForm',
  'ImportData',
  'GoToE',
  'GoToR',
  'AA',
])

function containsActiveContent(object: PDFObject): boolean {
  if (object instanceof PDFName) return disallowed.has(object.decodeText())
  if (object instanceof PDFStream) return containsActiveContent(object.dict)
  if (object instanceof PDFArray) return object.asArray().some(containsActiveContent)
  if (object instanceof PDFDict) {
    return object.entries().some(([key, value]) => containsActiveContent(key) || containsActiveContent(value))
  }
  // References are examined separately by enumerateIndirectObjects().
  return false
}

try {
  const pdf = await PDFDocument.load(workerData, { throwOnInvalidObject: true })
  const active = pdf.context.enumerateIndirectObjects().some(([, obj]) => containsActiveContent(obj))
  parentPort?.postMessage(!active && !pdf.isEncrypted && pdf.getPageCount() > 0)
} catch {
  parentPort?.postMessage(false)
}
