const optionalTextFields = {
  student: {
    name: 160,
    roll_number: 80,
    registration_number: 100,
    college: 200,
  },
  academic: {
    course: 120,
    academic_year: 40,
    examination_date: 60,
  },
}

function normalizedOptionalText(value) {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

export function validateAcademicResult(extraction, trustedExtraction = extraction) {
  const errors = {}
  const academic = extraction?.academic || {}
  const semester = Number(academic.semester)
  const examName = typeof academic.exam_name === 'string' ? academic.exam_name.trim() : ''
  const subjects = extraction?.subjects

  if (!Number.isInteger(semester) || semester < 1 || semester > 12) {
    errors.semester = 'Semester must be between 1 and 12.'
  }
  if (!examName || examName.length > 120) {
    errors.exam_name = 'Enter an examination name of at most 120 characters.'
  }
  if (!Array.isArray(subjects) || subjects.length < 1 || subjects.length > 50) {
    errors.subjects = 'Add between 1 and 50 subjects.'
  }
  for (const [section, fields] of Object.entries(optionalTextFields)) {
    for (const [field, maximumLength] of Object.entries(fields)) {
      const value = extraction?.[section]?.[field]
      if (value != null && (typeof value !== 'string' || value.length > maximumLength)) {
        errors[`${section}.${field}`] = `${field.replaceAll('_', ' ')} must be text no longer than ${maximumLength} characters.`
      }
    }
  }
  for (const field of ['cgpa', 'sgpa']) {
    const value = academic[field]
    if (value != null && (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 10)) {
      errors[`academic.${field}`] = `${field.toUpperCase()} must be a number from 0 to 10.`
    }
  }

  const normalized = []
  for (const [index, subject] of (Array.isArray(subjects) ? subjects : []).entries()) {
    const name = typeof subject?.subject_name === 'string' ? subject.subject_name.trim() : ''
    const obtained = subject?.obtained_marks
    const maximum = subject?.maximum_marks
    if (!name || name.length > 160) errors[`subjects.${index}.subject_name`] = 'Subject name is required and must be at most 160 characters.'
    if (typeof obtained !== 'number' || !Number.isFinite(obtained) || obtained < 0) errors[`subjects.${index}.obtained_marks`] = 'Obtained marks must be a non-negative number.'
    if (typeof maximum !== 'number' || !Number.isFinite(maximum) || maximum <= 0) errors[`subjects.${index}.maximum_marks`] = 'Maximum marks must be a positive number.'
    if (typeof obtained === 'number' && typeof maximum === 'number' && obtained > maximum) errors[`subjects.${index}.obtained_marks`] = 'Obtained marks cannot exceed maximum marks.'
    if (subject?.subject_code != null && (typeof subject.subject_code !== 'string' || subject.subject_code.length > 40)) errors[`subjects.${index}.subject_code`] = 'Subject code must be at most 40 characters.'
    if (subject?.grade != null && (typeof subject.grade !== 'string' || subject.grade.length > 12)) errors[`subjects.${index}.grade`] = 'Grade must be at most 12 characters.'
    if (subject?.credits != null && (typeof subject.credits !== 'number' || !Number.isFinite(subject.credits) || subject.credits < 0)) errors[`subjects.${index}.credits`] = 'Credits must be a non-negative number.'
    if (subject?.pass_status != null && !['pass', 'passed', 'fail', 'failed'].includes(subject.pass_status)) errors[`subjects.${index}.pass_status`] = 'Choose a supported pass status or leave it unstated.'
    if (errors[`subjects.${index}.subject_name`] || errors[`subjects.${index}.obtained_marks`] || errors[`subjects.${index}.maximum_marks`]) continue
    normalized.push({
      subject: {
        subject_code: normalizedOptionalText(subject.subject_code),
        subject_name: name,
        obtained_marks: obtained,
        maximum_marks: maximum,
        grade: normalizedOptionalText(subject.grade),
        credits: subject.credits ?? null,
        pass_status: subject.pass_status ?? null,
      },
      name,
      obtained,
      maximum,
    })
  }

  const originalSubjects = Array.isArray(trustedExtraction?.subjects) ? trustedExtraction.subjects : []
  const subjectsWithConfidence = normalized.map((item) => {
    const match = originalSubjects.find((original) =>
      (item.subject.subject_code && original.subject_code === item.subject.subject_code)
      || (original.subject_name && original.subject_name.toLowerCase() === item.name.toLowerCase()))
    const confidence = typeof match?.confidence === 'number' && Number.isFinite(match.confidence)
      ? Math.min(1, Math.max(0, match.confidence))
      : 0
    return { ...item, subject: { ...item.subject, confidence } }
  })
  const totalObtained = subjectsWithConfidence.reduce((sum, item) => sum + item.obtained, 0)
  const totalMaximum = subjectsWithConfidence.reduce((sum, item) => sum + item.maximum, 0)
  const trustedConfidence = typeof trustedExtraction?.confidence === 'number' && Number.isFinite(trustedExtraction.confidence)
    ? Math.min(1, Math.max(0, trustedExtraction.confidence))
    : 0
  const reviewedExtraction = {
    success: true,
    document_type: trustedExtraction?.document_type || 'unknown',
    student: Object.fromEntries(Object.keys(optionalTextFields.student).map((field) => [
      field,
      normalizedOptionalText(extraction?.student?.[field]),
    ])),
    academic: {
      course: normalizedOptionalText(academic.course),
      semester,
      academic_year: normalizedOptionalText(academic.academic_year),
      exam_name: examName,
      examination_date: normalizedOptionalText(academic.examination_date),
      cgpa: academic.cgpa ?? null,
      sgpa: academic.sgpa ?? null,
    },
    subjects: subjectsWithConfidence.map((item) => item.subject),
    overall: {
      obtained_marks: totalObtained,
      maximum_marks: totalMaximum,
      percentage: totalMaximum ? Math.round((totalObtained / totalMaximum) * 10000) / 100 : null,
    },
    confidence: trustedConfidence,
    warnings: Array.isArray(trustedExtraction?.warnings)
      ? trustedExtraction.warnings.filter((warning) => typeof warning === 'string').slice(0, 20)
      : [],
    requires_review: true,
  }

  return { errors, semester, examName, subjects: subjectsWithConfidence, reviewedExtraction }
}
