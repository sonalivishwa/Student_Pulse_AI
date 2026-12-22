import test from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import AcademicRecord from '../src/models/AcademicRecord.js'
import AcademicResultImport from '../src/models/AcademicResultImport.js'

test('academic records validate imported marks and source metadata', async () => {
  const record = new AcademicRecord({
    user: new mongoose.Types.ObjectId(),
    semester: 2,
    subject: 'Software Engineering',
    imported: true,
    assessments: [{
      name: 'End Semester Examination',
      obtained: 75,
      maximum: 100,
      subjectCode: '26CA201',
      grade: 'A',
      credits: 4,
      passStatus: 'pass',
      sourceImport: new mongoose.Types.ObjectId(),
      sourceDocument: { filename: 'marks.pdf', contentType: 'application/pdf', size: 1024 },
    }],
  })

  await record.validate()
  assert.equal(record.assessments[0].obtained, 75)
  assert.equal(record.assessments[0].sourceDocument.filename, 'marks.pdf')
})

test('academic result imports require an owner and source hash', async () => {
  const valid = new AcademicResultImport({
    user: new mongoose.Types.ObjectId(),
    documentHash: 'a'.repeat(64),
    filename: 'marks.pdf',
    contentType: 'application/pdf',
    size: 1024,
    documentId: 'document-1',
    extraction: { success: true },
  })
  await valid.validate()

  const missingHash = new AcademicResultImport({
    user: new mongoose.Types.ObjectId(),
    filename: 'marks.pdf',
    contentType: 'application/pdf',
    size: 1024,
    documentId: 'document-2',
    extraction: { success: true },
  })
  await assert.rejects(missingHash.validate(), mongoose.Error.ValidationError)
})
