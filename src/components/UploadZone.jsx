import { useState, useRef } from 'react'
import './UploadZone.css'

export default function UploadZone({ onFilesAdded }) {
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef(null)

  function handleDragOver(e) {
    e.preventDefault()
    setDragging(true)
  }

  function handleDragLeave(e) {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setDragging(false)
    }
  }

  function handleDrop(e) {
    e.preventDefault()
    setDragging(false)
    const files = e.dataTransfer.files
    if (files.length > 0) onFilesAdded(files)
  }

  function handleChange(e) {
    if (e.target.files.length > 0) onFilesAdded(e.target.files)
  }

  return (
    <div
      className={`upload-zone ${dragging ? 'dragging' : ''}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={() => inputRef.current.click()}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".dcm,.DCM,application/dicom"
        multiple
        hidden
        onChange={handleChange}
      />
      <div className="upload-icon">
        <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect x="4" y="12" width="56" height="40" rx="6" stroke="currentColor" strokeWidth="3" />
          <path d="M32 44V24M32 24L24 32M32 24L40 32" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M20 48h24" stroke="currentColor" strokeWidth="3" strokeLinecap="round" opacity="0.4" />
        </svg>
      </div>
      <h2 className="upload-title">Drop DICOM files here</h2>
      <p className="upload-sub">or click to browse your files</p>
      <div className="upload-formats">Supports .dcm files</div>
      <button
        className="upload-btn"
        onClick={(e) => { e.stopPropagation(); inputRef.current.click() }}
      >
        Select Files
      </button>
    </div>
  )
}
