import { useState, useCallback } from 'react'
import UploadZone from './components/UploadZone'
import ImageGallery from './components/ImageGallery'
import DicomViewer from './components/DicomViewer'
import { processFile } from './utils/dicomLoader'
import './App.css'

export default function App() {
  // Each entry is a processed series: { id, name, objectUrl, imageIds, numFrames, meta }
  const [series, setSeries]               = useState([])
  const [currentSeriesIdx, setSeriesIdx]  = useState(0)
  const [processing, setProcessing]       = useState(false)

  const handleFilesAdded = useCallback(async (fileList) => {
    setProcessing(true)
    try {
      const results = await Promise.all(Array.from(fileList).map(processFile))
      setSeries((prev) => [...prev, ...results])
      // If this is the first batch, select the first series
      setSeries((prev) => {
        if (prev.length > 0 && series.length === 0) setSeriesIdx(0)
        return prev
      })
    } catch (err) {
      console.error('Error processing DICOM files:', err)
    } finally {
      setProcessing(false)
    }
  }, [series.length])

  function handleRemoveSeries(idx) {
    setSeries((prev) => {
      URL.revokeObjectURL(prev[idx].objectUrl)
      const next = prev.filter((_, i) => i !== idx)
      setSeriesIdx((ci) => Math.min(ci, Math.max(0, next.length - 1)))
      return next
    })
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="logo-area">
          <span className="logo-icon">⬡</span>
          <span className="app-title">DICOM Viewer</span>
        </div>
        {series.length > 0 && (
          <label className="header-upload-btn">
            {processing ? 'Processing…' : '+ Add Series'}
            <input
              type="file"
              accept=".dcm,.DCM,application/dicom"
              multiple
              hidden
              onChange={(e) => handleFilesAdded(e.target.files)}
              disabled={processing}
            />
          </label>
        )}
      </header>

      <main className="app-main">
        {series.length === 0 ? (
          <div className="upload-page">
            {processing
              ? <div className="processing-msg">Processing DICOM files…</div>
              : <UploadZone onFilesAdded={handleFilesAdded} />}
          </div>
        ) : (
          <div className="viewer-layout">
            <aside className="sidebar">
              <div className="sidebar-header">
                <span>Series ({series.length})</span>
                <label className="add-btn" title="Add more DICOM files">
                  +
                  <input
                    type="file"
                    accept=".dcm,.DCM,application/dicom"
                    multiple
                    hidden
                    onChange={(e) => handleFilesAdded(e.target.files)}
                  />
                </label>
              </div>
              <ImageGallery
                series={series}
                currentIdx={currentSeriesIdx}
                onSelect={setSeriesIdx}
                onRemove={handleRemoveSeries}
              />
            </aside>

            <section className="viewer-panel">
              <DicomViewer
                series={series[currentSeriesIdx]}
                key={series[currentSeriesIdx]?.id}   /* remount when series changes */
              />
            </section>
          </div>
        )}
      </main>
    </div>
  )
}
