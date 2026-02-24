/**
 * dicomLoader.js
 *
 * Handles one-time cornerstone initialisation and DICOM file processing.
 * Parses the DICOM header to discover the frame count, then builds one
 * imageId per frame so the viewer can scroll through them.
 */

import cornerstone from 'cornerstone-core'
import cornerstoneWADOImageLoader from 'cornerstone-wado-image-loader'
import dicomParser from 'dicom-parser'

// ── Cornerstone / WADO loader init (idempotent) ───────────────────────────
let initialised = false
export function initCornerstone() {
  if (initialised) return
  initialised = true
  cornerstoneWADOImageLoader.external.cornerstone = cornerstone
  cornerstoneWADOImageLoader.external.dicomParser = dicomParser
  cornerstoneWADOImageLoader.configure({ useWebWorkers: false })
}

// ── Process a File object → series descriptor ─────────────────────────────
//
//  Returns:
//  {
//    id:         string          unique id for React keys
//    name:       string          filename
//    objectUrl:  string          blob: URL (kept alive until series is removed)
//    imageIds:   string[]        one per frame  e.g. ["wadouri:blob:...", ...]
//    numFrames:  number
//    meta: { patient, modality, date, series }
//  }
//
export async function processFile(file) {
  initCornerstone()

  const arrayBuffer = await file.arrayBuffer()
  const byteArray   = new Uint8Array(arrayBuffer)

  let numFrames = 1
  let meta = {}

  try {
    // Parse header only (stop before pixel data tag 7FE0,0010 for speed)
    const dataSet = dicomParser.parseDicom(byteArray, { untilTag: 'x7fe00010' })

    const raw = parseInt(dataSet.string('x00280008') || '1', 10)
    numFrames = Number.isFinite(raw) && raw > 0 ? raw : 1

    const g = (tag) => { try { return dataSet.string(tag) || null } catch { return null } }
    meta = {
      patient:  g('x00100010'),
      modality: g('x00080060'),
      date:     formatDate(g('x00080020')),
      series:   g('x0008103e'),
    }
  } catch (err) {
    console.warn(`[dicomLoader] Could not parse header for "${file.name}":`, err)
  }

  const objectUrl = URL.createObjectURL(file)

  // Build one imageId per frame.
  // Single-frame: no ?frame= suffix needed (some loaders prefer the clean URL).
  // Multi-frame:  ?frame=0 … ?frame=N-1
  const imageIds =
    numFrames === 1
      ? [`wadouri:${objectUrl}`]
      : Array.from({ length: numFrames }, (_, i) => `wadouri:${objectUrl}?frame=${i}`)

  return {
    id:        `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    name:      file.name,
    objectUrl,
    imageIds,
    numFrames,
    meta,
  }
}

function formatDate(raw) {
  if (!raw || raw.length < 8) return null
  return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`
}
