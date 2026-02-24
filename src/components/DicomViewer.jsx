import { useEffect, useRef, useState, useCallback } from 'react'
import cornerstone from 'cornerstone-core'
import { initCornerstone } from '../utils/dicomLoader'
import './DicomViewer.css'

export default function DicomViewer({ series }) {
  const elementRef = useRef(null)
  const enabledRef = useRef(false)
  const frameRef   = useRef(0)          // kept in sync for native listeners
  const totalRef   = useRef(0)

  const [frameIdx,  setFrameIdx]  = useState(0)
  const [viewport,  setViewport]  = useState(null)
  const [imgMeta,   setImgMeta]   = useState(null)  // { width, height } from loaded image
  const [error,     setError]     = useState(null)
  const [loading,   setLoading]   = useState(true)
  const [tool,      setTool]      = useState('pan')

  const drag = useRef(null)

  // keep refs current so native event handlers never close over stale values
  useEffect(() => { frameRef.current = frameIdx },         [frameIdx])
  useEffect(() => { totalRef.current = series?.numFrames ?? 0 }, [series])

  // ── Enable cornerstone element once on mount ────────────────────────────
  useEffect(() => {
    const el = elementRef.current
    if (!el || enabledRef.current) return
    initCornerstone()
    cornerstone.enable(el)
    enabledRef.current = true
    return () => {
      try { cornerstone.disable(el) } catch {}
      enabledRef.current = false
    }
  }, [])

  // ── Load a specific frame ───────────────────────────────────────────────
  const loadFrame = useCallback((idx) => {
    const el = elementRef.current
    if (!el || !enabledRef.current || !series) return

    const imageId = series.imageIds[idx]
    if (!imageId) return

    setLoading(true)
    setError(null)

    cornerstone.loadAndCacheImage(imageId)
      .then((image) => {
        cornerstone.displayImage(el, image)
        setViewport({ ...cornerstone.getViewport(el) })
        setImgMeta({ width: image.width, height: image.height })
        setLoading(false)
      })
      .catch((err) => {
        console.error('DICOM frame load error:', err)
        setError(`Could not load frame ${idx + 1}. File may be corrupted or unsupported.`)
        setLoading(false)
      })
  }, [series])

  // Load first frame whenever the series changes
  useEffect(() => {
    setFrameIdx(0)
    frameRef.current = 0
    loadFrame(0)
  }, [series, loadFrame])

  // Reload when frameIdx changes (driven by scroll / buttons / slider)
  useEffect(() => {
    loadFrame(frameIdx)
  }, [frameIdx, loadFrame])

  // ── Non-passive wheel: scroll = next/prev frame; Ctrl+scroll = zoom ────
  useEffect(() => {
    const el = elementRef.current
    if (!el) return

    function onWheel(e) {
      e.preventDefault()
      if (e.ctrlKey || e.metaKey) {
        // Ctrl + scroll → zoom
        if (!enabledRef.current) return
        try {
          const vp = cornerstone.getViewport(el)
          if (!vp) return
          vp.scale = Math.max(0.05, vp.scale * (e.deltaY > 0 ? 0.9 : 1.1))
          cornerstone.setViewport(el, vp)
          setViewport({ ...vp })
        } catch {}
      } else {
        // scroll → navigate frames
        const total = totalRef.current
        const next  = e.deltaY > 0
          ? Math.min(total - 1, frameRef.current + 1)
          : Math.max(0, frameRef.current - 1)
        if (next !== frameRef.current) setFrameIdx(next)
      }
    }

    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])   // runs once; uses refs for current values — no stale closures

  // ── Keyboard: arrows navigate frames ──────────────────────────────────
  useEffect(() => {
    function onKey(e) {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return
      const total = totalRef.current
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault()
        setFrameIdx((f) => Math.min(total - 1, f + 1))
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault()
        setFrameIdx((f) => Math.max(0, f - 1))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // ── Viewport helpers ───────────────────────────────────────────────────
  function applyViewport(patch) {
    const el = elementRef.current
    if (!el || !enabledRef.current) return
    try {
      const vp   = cornerstone.getViewport(el)
      const next = { ...vp, ...patch }
      cornerstone.setViewport(el, next)
      setViewport({ ...next })
    } catch {}
  }

  function resetViewport() {
    const el = elementRef.current
    if (!el || !enabledRef.current) return
    try {
      cornerstone.reset(el)
      setViewport({ ...cornerstone.getViewport(el) })
    } catch {}
  }

  function zoomIn()      { applyViewport({ scale: (viewport?.scale ?? 1) * 1.15 }) }
  function zoomOut()     { applyViewport({ scale: Math.max(0.05, (viewport?.scale ?? 1) / 1.15) }) }
  function invertImage() { applyViewport({ invert: !viewport?.invert }) }

  // ── Mouse drag: pan / zoom / window-level ─────────────────────────────
  const onMouseDown = useCallback((e) => {
    if (e.button !== 0) return
    drag.current = { x: e.clientX, y: e.clientY, vp: viewport }
  }, [viewport])

  const onMouseMove = useCallback((e) => {
    if (!drag.current) return
    const dx = e.clientX - drag.current.x
    const dy = e.clientY - drag.current.y

    if (tool === 'pan') {
      applyViewport({
        translation: {
          x: (drag.current.vp?.translation?.x ?? 0) + dx,
          y: (drag.current.vp?.translation?.y ?? 0) + dy,
        },
      })
    } else if (tool === 'zoom') {
      applyViewport({ scale: Math.max(0.05, (drag.current.vp?.scale ?? 1) * (1 - dy * 0.005)) })
    } else if (tool === 'wl') {
      applyViewport({
        voi: {
          windowWidth:  Math.max(1, (drag.current.vp?.voi?.windowWidth  ?? 400) + dx * 3),
          windowCenter: (drag.current.vp?.voi?.windowCenter ?? 40) + dy,
        },
      })
    }
  }, [tool, viewport])

  const onMouseUp = useCallback(() => { drag.current = null }, [])

  // ── Scroll rail click-to-jump ──────────────────────────────────────────
  const railRef = useRef(null)
  function onRailClick(e) {
    if (!railRef.current || !series || series.numFrames < 2) return
    const rect  = railRef.current.getBoundingClientRect()
    const ratio = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height))
    setFrameIdx(Math.round(ratio * (series.numFrames - 1)))
  }

  const total    = series?.numFrames ?? 1
  const thumbPct = total > 1 ? (frameIdx / (total - 1)) * 100 : 0
  const meta     = series?.meta ?? {}

  // ── Render ─────────────────────────────────────────────────────────────
  return (
    <div className="dicom-viewer">

      {/* ── Toolbar ── */}
      <div className="viewer-toolbar">
        <div className="tool-group">
          {[
            { id: 'pan',  label: 'Pan',  icon: '✥',  title: 'Pan — drag to move image' },
            { id: 'zoom', label: 'Zoom', icon: '⊕',  title: 'Zoom — drag up/down' },
            { id: 'wl',   label: 'W/L',  icon: '◑',  title: 'Window/Level — drag to adjust' },
          ].map((t) => (
            <button
              key={t.id}
              className={`tool-btn ${tool === t.id ? 'active' : ''}`}
              onClick={() => setTool(t.id)}
              title={t.title}
            >
              <span className="tool-icon">{t.icon}</span>
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        <div className="tool-divider" />

        <div className="tool-group">
          <button className="tool-btn icon-only" onClick={zoomIn}        title="Zoom In">+</button>
          <button className="tool-btn icon-only" onClick={zoomOut}       title="Zoom Out">−</button>
          <button className="tool-btn icon-only" onClick={invertImage}   title="Invert">Inv</button>
          <button className="tool-btn icon-only" onClick={resetViewport} title="Reset view">↺</button>
        </div>

        <div className="tool-divider" />

        {/* Frame navigation */}
        <div className="slice-nav">
          <button
            className="tool-btn icon-only"
            onClick={() => setFrameIdx((f) => Math.max(0, f - 1))}
            disabled={frameIdx === 0}
            title="Previous frame (↑)"
          >◀</button>

          <span className="slice-label">{frameIdx + 1} / {total}</span>

          <button
            className="tool-btn icon-only"
            onClick={() => setFrameIdx((f) => Math.min(total - 1, f + 1))}
            disabled={frameIdx === total - 1}
            title="Next frame (↓)"
          >▶</button>
        </div>

        {total > 1 && (
          <input
            type="range"
            className="frame-scrubber"
            min={0}
            max={total - 1}
            value={frameIdx}
            onChange={(e) => setFrameIdx(Number(e.target.value))}
            title={`Frame ${frameIdx + 1} of ${total}`}
          />
        )}

        <span className="toolbar-hint">Scroll ↕ to navigate · Ctrl+scroll to zoom</span>
      </div>

      {/* ── Main viewer area ── */}
      <div className="canvas-area">

        {/* Loading overlay */}
        {loading && (
          <div className="overlay">
            <div className="spinner" />
            <span>Loading frame {frameIdx + 1}…</span>
          </div>
        )}

        {/* Error overlay */}
        {error && !loading && (
          <div className="overlay overlay-error">
            <span className="error-icon">⚠</span>
            <span>{error}</span>
          </div>
        )}

        {/* Cornerstone render target — must be a <div> */}
        <div
          ref={elementRef}
          className="cornerstone-element"
          onMouseDown={onMouseDown}
          onMouseMove={onMouseMove}
          onMouseUp={onMouseUp}
          onMouseLeave={onMouseUp}
          style={{
            cursor: tool === 'pan'  ? 'grab'
                  : tool === 'zoom' ? 'ns-resize'
                  : 'crosshair',
          }}
        />

        {/* ── HUD overlays ── */}
        {!loading && !error && (
          <>
            {/* Top-left: study / patient info */}
            <div className="hud top-left">
              {meta.patient  && <div><span className="hud-key">Patient</span>{meta.patient}</div>}
              {meta.modality && <div><span className="hud-key">Modality</span>{meta.modality}</div>}
              {meta.date     && <div><span className="hud-key">Date</span>{meta.date}</div>}
              {meta.series   && <div className="hud-series">{meta.series}</div>}
            </div>

            {/* Top-right: window / level */}
            {viewport?.voi && (
              <div className="hud top-right">
                <div>WW <span className="hud-val">{Math.round(viewport.voi.windowWidth)}</span></div>
                <div>WC <span className="hud-val">{Math.round(viewport.voi.windowCenter)}</span></div>
              </div>
            )}

            {/* Bottom-left: image size + zoom */}
            <div className="hud bottom-left">
              {imgMeta && <div>{imgMeta.width} × {imgMeta.height} px</div>}
              {viewport && (
                <div>Zoom <span className="hud-val">{((viewport.scale ?? 1) * 100).toFixed(0)}%</span></div>
              )}
            </div>

            {/* Bottom-right: frame counter */}
            <div className="hud bottom-right">
              <div className="slice-counter">{frameIdx + 1} / {total}</div>
              {series?.name && <div className="hud-filename">{series.name}</div>}
            </div>
          </>
        )}

        {/* ── Right-edge scroll rail ── */}
        {total > 1 && (
          <div className="scroll-rail" ref={railRef} onClick={onRailClick} title="Click to jump to frame">
            <div className="scroll-track">
              <div className="scroll-thumb" style={{ top: `${thumbPct}%` }} />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
