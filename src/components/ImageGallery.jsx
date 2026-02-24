import { useEffect, useRef } from 'react'
import './ImageGallery.css'

export default function ImageGallery({ series, currentIdx, onSelect, onRemove }) {
  const activeRef = useRef(null)

  // Keep active item scrolled into view
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [currentIdx])

  return (
    <div className="gallery">
      {series.map((s, i) => (
        <div
          key={s.id}
          ref={i === currentIdx ? activeRef : null}
          className={`gallery-item ${i === currentIdx ? 'active' : ''}`}
          onClick={() => onSelect(i)}
        >
          <div className="gallery-thumb">
            <DicomThumb modality={s.meta?.modality} />
          </div>

          <div className="gallery-info">
            <span className="gallery-name" title={s.name}>{s.name}</span>
            <span className="gallery-frames">
              {s.numFrames > 1 ? `${s.numFrames} frames` : '1 frame'}
              {s.meta?.modality ? ` · ${s.meta.modality}` : ''}
            </span>
          </div>

          <button
            className="gallery-remove"
            title="Remove series"
            onClick={(e) => { e.stopPropagation(); onRemove(i) }}
          >×</button>
        </div>
      ))}
    </div>
  )
}

function DicomThumb({ modality }) {
  return (
    <div className="thumb-placeholder">
      <svg viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="2" y="2" width="36" height="36" rx="4" stroke="currentColor" strokeWidth="2" />
        <path d="M10 20h6M26 20h4M20 10v6M20 26v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <circle cx="20" cy="20" r="5" stroke="currentColor" strokeWidth="2" />
      </svg>
      {modality && <span className="thumb-modality">{modality}</span>}
    </div>
  )
}
