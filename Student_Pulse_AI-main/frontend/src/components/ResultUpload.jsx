import { useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  FileCheck2,
  FileText,
  Image,
  LoaderCircle,
  Plus,
  RotateCcw,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react'
import { apiRequest, uploadRequest } from '../api'

const MAX_FILE_SIZE = 10 * 1024 * 1024
const ACCEPTED_EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png']

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function validateFile(file) {
  const extension = file.name.split('.').pop()?.toLowerCase()
  if (!ACCEPTED_EXTENSIONS.includes(extension)) return 'Choose a PDF, JPG, JPEG, or PNG file.'
  if (file.size > MAX_FILE_SIZE) return 'The maximum file size is 10 MB.'
  if (!file.size) return 'This file is empty.'
  return ''
}

function updateNested(value, section, field, nextValue) {
  return { ...value, [section]: { ...value[section], [field]: nextValue } }
}

function asNumber(value) {
  if (value === '' || value === null || value === undefined) return null
  const number = Number(value)
  return Number.isFinite(number) ? number : value
}

function ResultUpload({ onClose, onImported }) {
  const [file, setFile] = useState(null)
  const [stage, setStage] = useState('upload')
  const [progress, setProgress] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState(null)
  const [extraction, setExtraction] = useState(null)
  const [saving, setSaving] = useState(false)

  const chooseFile = (candidate) => {
    const validationError = validateFile(candidate)
    setError(validationError)
    if (!validationError) setFile(candidate)
  }

  const upload = async () => {
    if (!file) return
    setStage('processing')
    setError('')
    setProgress(0)
    try {
      const response = await uploadRequest('/academic-results/upload', file, setProgress)
      setDraft(response.data)
      setExtraction(response.data.extraction)
      setStage('review')
    } catch (uploadError) {
      setError(uploadError.message)
      setStage('error')
    }
  }

  const cancel = async () => {
    if (draft?.importId) {
      try {
        await apiRequest(`/academic-results/${draft.importId}`, { method: 'DELETE' })
      } catch (cancelError) {
        setError(`Unable to discard this draft: ${cancelError.message}`)
        return
      }
    }
    onClose()
  }

  const confirm = async (event) => {
    event.preventDefault()
    setError('')
    setSaving(true)
    try {
      const reviewed = {
        ...extraction,
        academic: {
          ...extraction.academic,
          semester: asNumber(extraction.academic.semester),
          cgpa: asNumber(extraction.academic.cgpa),
          sgpa: asNumber(extraction.academic.sgpa),
        },
        subjects: extraction.subjects.map((subject) => ({
          ...subject,
          obtained_marks: asNumber(subject.obtained_marks),
          maximum_marks: asNumber(subject.maximum_marks),
          credits: asNumber(subject.credits),
        })),
      }
      await apiRequest('/academic-results/confirm', {
        method: 'POST',
        body: JSON.stringify({ importId: draft.importId, extraction: reviewed }),
      })
      await onImported()
    } catch (confirmError) {
      setError(confirmError.message)
    } finally {
      setSaving(false)
    }
  }

  const updateSubject = (index, field, value) => {
    setExtraction((current) => ({
      ...current,
      subjects: current.subjects.map((subject, row) => row === index ? { ...subject, [field]: value } : subject),
    }))
  }

  const addSubject = () => {
    setExtraction((current) => ({
      ...current,
      subjects: [...current.subjects, {
        subject_code: '',
        subject_name: '',
        obtained_marks: '',
        maximum_marks: '',
        grade: '',
        credits: '',
        pass_status: null,
        confidence: 0,
      }],
    }))
  }

  const removeSubject = (index) => {
    setExtraction((current) => ({
      ...current,
      subjects: current.subjects.filter((_, row) => row !== index),
    }))
  }

  const student = extraction?.student
  const academic = extraction?.academic
  const overall = extraction?.overall

  return (
    <div className="upload-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && stage !== 'processing' && !saving) cancel()
    }}>
      <section className={`upload-dialog ${stage === 'review' ? 'upload-dialog-review' : ''}`} role="dialog" aria-modal="true" aria-labelledby="upload-dialog-title">
        <header className="upload-dialog-header">
          <div>
            <p className="eyebrow">ACADEMIC RESULTS</p>
            <h2 id="upload-dialog-title">{stage === 'review' ? 'Review extracted results' : 'Upload your marksheet'}</h2>
            <p>{stage === 'review' ? 'Check and correct every field before importing.' : 'Extract subjects and marks from your result document.'}</p>
          </div>
          <button type="button" className="icon-button" aria-label="Close upload dialog" onClick={cancel} disabled={stage === 'processing' || saving}><X size={18} /></button>
        </header>

        {stage !== 'review' && <>
          <div
            className={`upload-dropzone ${dragging ? 'is-dragging' : ''} ${file ? 'has-file' : ''}`}
            onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault()
              setDragging(false)
              if (event.dataTransfer.files[0]) chooseFile(event.dataTransfer.files[0])
            }}
          >
            <input
              id="result-file-input"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              onChange={(event) => {
                if (event.target.files[0]) chooseFile(event.target.files[0])
                event.target.value = ''
              }}
              disabled={stage === 'processing'}
            />
            {file ? (
              <div className="upload-file">
                <span className="upload-file-icon">{file.type === 'application/pdf' ? <FileText size={22} /> : <Image size={22} />}</span>
                <span className="upload-file-details"><b>{file.name}</b><small>{formatBytes(file.size)}</small></span>
                {stage !== 'processing' && <button className="upload-icon-button" type="button" aria-label="Remove selected file" onClick={() => { setFile(null); setError('') }}><Trash2 size={17} /></button>}
              </div>
            ) : (
              <label htmlFor="result-file-input" className="upload-prompt">
                <span className="upload-cloud"><UploadCloud size={24} /></span>
                <b>Drag and drop your result here</b>
                <span>or <u>browse files</u></span>
                <small>PDF, JPG, JPEG or PNG · Up to 10 MB</small>
              </label>
            )}
          </div>

          {stage === 'processing' && (
            <div className="upload-processing" role="status" aria-live="polite">
              <div className="upload-processing-heading"><LoaderCircle size={18} className="spin" /><span>{progress < 100 ? 'Uploading document…' : 'Reading marks and preparing review…'}</span><b>{progress}%</b></div>
              <div className={`upload-progress ${progress === 100 ? 'is-processing' : ''}`}><span style={{ width: `${progress}%` }} /></div>
              <p>Your document is processed privately and is not saved as a permanent file.</p>
            </div>
          )}

          {stage === 'error' && (
            <div className="upload-alert upload-alert-error" role="alert"><AlertCircle size={17} /><span>{error}</span></div>
          )}
          {stage === 'upload' && error && <p className="error-text" role="alert">{error}</p>}

          <footer className="upload-actions">
            <button type="button" className="btn btn-ghost" onClick={cancel} disabled={stage === 'processing'}>Cancel</button>
            {stage === 'error' && <button type="button" className="btn btn-secondary" onClick={upload} disabled={!file}><RotateCcw size={16} /> Retry</button>}
            {stage === 'upload' && <button type="button" className="btn btn-primary" onClick={upload} disabled={!file || Boolean(error)}><UploadCloud size={17} /> Upload result</button>}
          </footer>
        </>}

        {stage === 'review' && extraction && (
          <form onSubmit={confirm} className="result-review">
            <div className="upload-alert upload-alert-info">
              <FileCheck2 size={18} />
              <span>Extraction confidence: <b>{Math.round(extraction.confidence * 100)}%</b>. Please verify all values; the result will only be imported after your confirmation.</span>
            </div>
            {extraction.warnings?.length > 0 && <div className="review-warnings"><b>Review notes</b><ul>{extraction.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></div>}

            <section className="review-section">
              <h3>Student and examination details</h3>
              <div className="review-grid">
                {[
                  ['student', 'name', 'Student name', 'text'],
                  ['student', 'roll_number', 'Roll number', 'text'],
                  ['student', 'registration_number', 'Registration number', 'text'],
                  ['student', 'college', 'College or university', 'text'],
                  ['academic', 'course', 'Course', 'text'],
                  ['academic', 'semester', 'Semester', 'number'],
                  ['academic', 'academic_year', 'Academic year', 'text'],
                  ['academic', 'exam_name', 'Examination name', 'text'],
                  ['academic', 'examination_date', 'Examination date', 'text'],
                  ['academic', 'cgpa', 'CGPA', 'number'],
                  ['academic', 'sgpa', 'SGPA', 'number'],
                ].map(([section, field, label, type]) => (
                  <label key={`${section}-${field}`}>{label}
                    <input
                      type={type}
                      min={field === 'semester' ? 1 : field === 'cgpa' || field === 'sgpa' ? 0 : undefined}
                      max={field === 'semester' ? 12 : field === 'cgpa' || field === 'sgpa' ? 10 : undefined}
                      step={field === 'cgpa' || field === 'sgpa' ? '0.01' : 'any'}
                      value={(section === 'student' ? student?.[field] : academic?.[field]) ?? ''}
                      onChange={(event) => setExtraction((current) => updateNested(current, section, field, event.target.value))}
                      required={field === 'semester' || field === 'exam_name'}
                    />
                  </label>
                ))}
              </div>
            </section>

            <section className="review-section">
              <div className="review-subject-heading">
                <div><h3>Subjects</h3><p>Correct marks, remove incorrect rows, or add missing subjects.</p></div>
                <button type="button" className="icon-text-button" onClick={addSubject}><Plus size={16} /> Add subject</button>
              </div>
              <div className="review-subjects">
                {extraction.subjects.map((subject, index) => (
                  <article className="review-subject" key={`subject-${index}`}>
                    <div className="review-subject-title"><b>Subject {index + 1}</b><span>{Math.round((subject.confidence || 0) * 100)}% confidence</span><button type="button" className="upload-icon-button" aria-label={`Remove subject ${index + 1}`} onClick={() => removeSubject(index)}><Trash2 size={16} /></button></div>
                    <div className="review-grid review-grid-subject">
                      {[
                        ['subject_name', 'Subject name', 'text'],
                        ['subject_code', 'Subject code', 'text'],
                        ['obtained_marks', 'Obtained marks', 'number'],
                        ['maximum_marks', 'Maximum marks', 'number'],
                        ['grade', 'Grade', 'text'],
                        ['credits', 'Credits', 'number'],
                      ].map(([field, label, type]) => (
                        <label key={field}>{label}<input
                          type={type}
                          min={type === 'number' ? 0 : undefined}
                          step={type === 'number' ? 'any' : undefined}
                          value={subject[field] ?? ''}
                          onChange={(event) => updateSubject(index, field, event.target.value)}
                          required={['subject_name', 'obtained_marks', 'maximum_marks'].includes(field)}
                        /></label>
                      ))}
                      <label>Pass status<select value={subject.pass_status || ''} onChange={(event) => updateSubject(index, 'pass_status', event.target.value || null)}><option value="">Not stated</option><option value="pass">Pass</option><option value="passed">Passed</option><option value="fail">Fail</option><option value="failed">Failed</option></select></label>
                    </div>
                  </article>
                ))}
                {!extraction.subjects.length && <p className="muted">No subjects were extracted. Add each subject manually before importing.</p>}
              </div>
            </section>

            <div className="review-overall">
              <div><span>Extracted total</span><b>{overall?.obtained_marks ?? '—'} / {overall?.maximum_marks ?? '—'}</b></div>
              <div><span>Overall percentage</span><b>{overall?.percentage == null ? '—' : `${overall.percentage}%`}</b></div>
            </div>

            {error && <div className="upload-alert upload-alert-error" role="alert"><AlertCircle size={17} /><span>{error}</span></div>}
            <footer className="upload-actions">
              <button type="button" className="btn btn-ghost" onClick={cancel} disabled={saving}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={saving || !extraction.subjects.length}>
                {saving ? <><LoaderCircle size={16} className="spin" /> Importing…</> : <><CheckCircle2 size={17} /> Confirm &amp; Import Results</>}
              </button>
            </footer>
          </form>
        )}
      </section>
    </div>
  )
}

export default ResultUpload
