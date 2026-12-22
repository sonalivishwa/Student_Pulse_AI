import test from 'node:test'
import assert from 'node:assert/strict'
import { validateAcademicResult } from '../src/academicResultValidation.js'

const validExtraction = {
  academic: { semester: 2, exam_name: 'End Semester Examination' },
  subjects: [{
    subject_name: 'Software Engineering',
    obtained_marks: 75,
    maximum_marks: 100,
  }],
}

test('accepts a reviewed result with valid marks', () => {
  const result = validateAcademicResult(validExtraction)

  assert.deepEqual(result.errors, {})
  assert.equal(result.semester, 2)
  assert.equal(result.examName, 'End Semester Examination')
  assert.equal(result.subjects[0].name, 'Software Engineering')
})

test('rejects missing subject names, negative marks, zero maximums, and over-maximum marks', () => {
  const result = validateAcademicResult({
    academic: { semester: 13, exam_name: '' },
    subjects: [
      { subject_name: '', obtained_marks: 10, maximum_marks: 100 },
      { subject_name: 'Negative', obtained_marks: -1, maximum_marks: 100 },
      { subject_name: 'No maximum', obtained_marks: 0, maximum_marks: 0 },
      { subject_name: 'Over maximum', obtained_marks: 101, maximum_marks: 100 },
    ],
  })

  assert.ok(result.errors.semester)
  assert.ok(result.errors.exam_name)
  assert.ok(result.errors['subjects.0.subject_name'])
  assert.ok(result.errors['subjects.1.obtained_marks'])
  assert.ok(result.errors['subjects.2.maximum_marks'])
  assert.ok(result.errors['subjects.3.obtained_marks'])
  assert.deepEqual(result.subjects, [])
})

test('rejects an empty result and non-numeric mark values', () => {
  const result = validateAcademicResult({
    academic: { semester: '1', exam_name: 'Annual Examination' },
    subjects: [{ subject_name: 'Mathematics', obtained_marks: '70', maximum_marks: 100 }],
  })

  assert.ok(result.errors['subjects.0.obtained_marks'])
  assert.deepEqual(validateAcademicResult({ academic: {}, subjects: [] }).errors.subjects, 'Add between 1 and 50 subjects.')
})
