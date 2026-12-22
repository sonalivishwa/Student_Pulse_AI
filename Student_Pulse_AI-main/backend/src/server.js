import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { body, validationResult } from 'express-validator'
import { OAuth2Client } from 'google-auth-library'
import { GoogleGenAI } from '@google/genai'
import crypto from 'node:crypto'
import axios from 'axios'
import multer from 'multer'
import FormData from 'form-data'
import User from './models/User.js'
import StudentProfile from './models/StudentProfile.js'
import AcademicRecord from './models/AcademicRecord.js'
import AcademicResultImport from './models/AcademicResultImport.js'
import { validateAcademicResult } from './academicResultValidation.js'
import Skill from './models/Skill.js'
import Project from './models/Project.js'
import GeminiCache from './models/GeminiCache.js'
import LearningRoadmap from './models/LearningRoadmap.js'
import InterviewSession from './models/InterviewSession.js'
import ActionTask from './models/ActionTask.js'
import { createRoadmapActionTasks } from './roadmapActionTasks.js'
import Certification from './models/Certification.js'
import Achievement from './models/Achievement.js'
import ReadinessSnapshot from './models/ReadinessSnapshot.js'
import ActivityLog from './models/ActivityLog.js'

const app = express()
const port = Number(process.env.PORT || 5000)
const allowedOrigin = process.env.FRONTEND_URL || 'http://localhost:5173'
const resultUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 2 },
  fileFilter: (_req, file, callback) => {
    const extension = file.originalname.split('.').pop()?.toLowerCase()
    const allowed = {
      pdf: ['application/pdf'],
      jpg: ['image/jpeg'],
      jpeg: ['image/jpeg'],
      png: ['image/png'],
    }
    if (!allowed[extension] || !allowed[extension].includes(file.mimetype)) {
      return callback(Object.assign(new Error('Upload a PDF, JPG, JPEG, or PNG file.'), {
        status: 415,
        code: 'UNSUPPORTED_FILE_TYPE',
      }))
    }
    callback(null, true)
  },
})

app.use(helmet())
app.use(cors({ origin: allowedOrigin, credentials: true }))
app.use(express.json({ limit: '1mb' }))
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 300 }))

app.use((error, _req, res, next) => {
  if (error instanceof SyntaxError && 'body' in error) {
    return res.status(400).json({
      success: false,
      data: null,
      error: { code: 'INVALID_JSON', message: 'Request body must be valid JSON' },
    })
  }
  next(error)
})

const jwtSecret = process.env.JWT_SECRET
if (!jwtSecret && process.env.NODE_ENV === 'production') {
  throw new Error('JWT_SECRET is required in production')
}
const effectiveJwtSecret = jwtSecret || 'development-only-secret-change-me'
const databaseReady = () => mongoose.connection.readyState === 1
const requireDatabase = (_req, res, next) => {
  if (!databaseReady()) {
    return res.status(503).json({
      success: false,
      data: null,
      error: {
        code: 'DATABASE_NOT_CONFIGURED',
        message: 'Database is not configured or unavailable. Set MONGODB_URI in backend/.env.',
      },
    })
  }
  next()
}
const signToken = (user) => jwt.sign({ sub: user._id.toString(), role: user.role }, effectiveJwtSecret, { expiresIn: '7d' })
const authorize = async (req, res, next) => {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '')
  if (!token) return res.status(401).json({ success: false, data: null, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } })
  try {
    const payload = jwt.verify(token, effectiveJwtSecret)
    req.userId = payload.sub
    req.userRole = payload.role
    next()
  } catch {
    res.status(401).json({ success: false, data: null, error: { code: 'INVALID_TOKEN', message: 'Token is invalid or expired' } })
  }
}
const validate = (req, res, next) => {
  const result = validationResult(req)
  if (!result.isEmpty()) return res.status(400).json({ success: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Invalid request fields', fields: result.mapped() } })
  next()
}

app.get('/health', (_req, res) => res.json({
  status: 'ok',
  service: 'node-backend',
  database: databaseReady() ? 'connected' : 'disconnected',
}))
app.get('/api', (_req, res) => res.json({
  success: true,
  data: { name: 'StudentPulse AI API', version: '1.0.0' },
  error: null,
}))

// Backward-compatible routing: existing frontend can call /api while
// integrations and external clients use the versioned /api/v1 namespace.
app.use('/api/v1', (req, _res, next) => {
  req.url = `/api${req.url}`
  next()
})

app.get('/api/docs', (_req, res) => res.json({
  openapi: '3.0.3',
  info: { title: 'StudentPulse AI API', version: '1.0.0' },
  servers: [{ url: '/api' }],
  paths: {
    '/auth/register': { post: { summary: 'Register a student' } },
    '/auth/login': { post: { summary: 'Authenticate a student' } },
    '/dashboard': { get: { summary: 'Get evidence-based dashboard data' } },
    '/assessments': { get: { summary: 'List academic assessments' }, post: { summary: 'Create an academic assessment' } },
    '/academic-results/upload': { post: { summary: 'Upload a marksheet for extraction and review' } },
    '/academic-results/confirm': { post: { summary: 'Confirm and import reviewed marks' } },
    '/academic-results/history': { get: { summary: 'List confirmed result imports' } },
    '/academic-results/{id}': { delete: { summary: 'Delete an imported result' } },
    '/skills': { get: { summary: 'List skills' }, post: { summary: 'Create a skill' } },
    '/projects': { get: { summary: 'List projects' }, post: { summary: 'Create a project' } },
    '/certifications': { get: { summary: 'List certifications' }, post: { summary: 'Create a certification' } },
    '/achievements': { get: { summary: 'List achievements' }, post: { summary: 'Create an achievement' } },
    '/skill-gaps': { get: { summary: 'Analyze target-role skill gaps' } },
    '/interviews/evaluate': { post: { summary: 'Evaluate an interview answer' } },
    '/action-plans/generate': { post: { summary: 'Generate action plans' } },
    '/readiness/calculate': { post: { summary: 'Calculate and snapshot readiness' } },
  },
}))

app.post('/api/auth/register',
  [body('name').trim().isLength({ min: 2, max: 100 }), body('email').isEmail().normalizeEmail(), body('password').isLength({ min: 8 })],
  validate,
  requireDatabase,
  async (req, res, next) => {
    try {
      const existing = await User.findOne({ email: req.body.email })
      if (existing) return res.status(409).json({ success: false, data: null, error: { code: 'EMAIL_EXISTS', message: 'An account already exists for this email' } })
      const passwordHash = await bcrypt.hash(req.body.password, 12)
      const user = await User.create({ name: req.body.name, email: req.body.email, passwordHash })
      res.status(201).json({ success: true, data: { token: signToken(user), user: { id: user._id, name: user.name, email: user.email, onboardingComplete: false } }, error: null })
    } catch (error) { next(error) }
  })

app.post('/api/auth/login',
  [body('email').isEmail().normalizeEmail(), body('password').isString()],
  validate,
  requireDatabase,
  async (req, res, next) => {
    try {
      const user = await User.findOne({ email: req.body.email }).select('+passwordHash')
      if (!user || !user.passwordHash || !(await bcrypt.compare(req.body.password, user.passwordHash))) {
        return res.status(401).json({ success: false, data: null, error: { code: 'INVALID_LOGIN', message: 'Email or password is incorrect' } })
      }
      res.json({ success: true, data: { token: signToken(user), user: { id: user._id, name: user.name, email: user.email, onboardingComplete: user.onboardingComplete } }, error: null })
    } catch (error) { next(error) }
  })

app.post('/api/auth/google', requireDatabase, body('credential').isString(), validate, async (req, res, next) => {
  try {
    if (!process.env.GOOGLE_CLIENT_ID) return res.status(503).json({ success: false, data: null, error: { code: 'GOOGLE_NOT_CONFIGURED', message: 'Google sign-in is not configured' } })
    const ticket = await new OAuth2Client(process.env.GOOGLE_CLIENT_ID).verifyIdToken({ idToken: req.body.credential, audience: process.env.GOOGLE_CLIENT_ID })
    const payload = ticket.getPayload()
    if (!payload?.sub || !payload.email || payload.email_verified !== true) throw Object.assign(new Error('Google identity could not be verified'), { status: 401, code: 'INVALID_GOOGLE_TOKEN' })
    let user = await User.findOne({ googleSub: payload.sub })
    if (!user) user = await User.findOne({ email: payload.email }) || await User.create({ name: payload.name || payload.email.split('@')[0], email: payload.email, googleSub: payload.sub, authProvider: 'google' })
    res.json({ success: true, data: { token: signToken(user), user: { id: user._id, name: user.name, email: user.email, onboardingComplete: user.onboardingComplete } }, error: null })
  } catch (error) { next(error.status ? error : Object.assign(error, { status: 401, code: 'INVALID_GOOGLE_TOKEN' })) }
})

app.post('/api/auth/logout', authorize, (_req, res) => {
  res.json({ success: true, data: { loggedOut: true }, error: null })
})

app.post('/api/auth/forgot-password',
  [body('email').isEmail().normalizeEmail()],
  validate,
  requireDatabase,
  async (req, res, next) => {
    try {
      const user = await User.findOne({ email: req.body.email }).select('+passwordResetTokenHash +passwordResetExpiresAt')
      if (user) {
        const resetToken = crypto.randomBytes(32).toString('hex')
        user.passwordResetTokenHash = crypto.createHash('sha256').update(resetToken).digest('hex')
        user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60 * 1000)
        await user.save()
        if (process.env.NODE_ENV !== 'production') {
          console.info(`Password reset token generated for ${user.email}`)
          return res.json({ success: true, data: { resetToken }, error: null })
        }
      }
      res.json({ success: true, data: { message: 'If the account exists, reset instructions have been generated.' }, error: null })
    } catch (error) { next(error) }
  })

app.post('/api/auth/reset-password',
  [body('token').isString().isLength({ min: 32 }), body('password').isLength({ min: 8, max: 128 })],
  validate,
  requireDatabase,
  async (req, res, next) => {
    try {
      const tokenHash = crypto.createHash('sha256').update(req.body.token).digest('hex')
      const user = await User.findOne({
        passwordResetTokenHash: tokenHash,
        passwordResetExpiresAt: { $gt: new Date() },
      }).select('+passwordResetTokenHash +passwordResetExpiresAt')
      if (!user) return res.status(400).json({ success: false, data: null, error: { code: 'INVALID_RESET_TOKEN', message: 'Reset token is invalid or expired' } })
      user.passwordHash = await bcrypt.hash(req.body.password, 12)
      user.passwordResetTokenHash = undefined
      user.passwordResetExpiresAt = undefined
      await user.save()
      res.json({ success: true, data: { reset: true }, error: null })
    } catch (error) { next(error) }
  })

app.get('/api/profile', authorize, requireDatabase, async (req, res, next) => {
  try {
    const [user, profile] = await Promise.all([User.findById(req.userId), StudentProfile.findOne({ user: req.userId })])
    res.json({ success: true, data: { user: { id: user._id, name: user.name, email: user.email }, profile: profile || null }, error: null })
  } catch (error) { next(error) }
})

app.put('/api/profile', authorize, requireDatabase, async (req, res, next) => {
  try {
    const allowed = ['college', 'degree', 'semester', 'cgpa', 'skills', 'languages', 'frameworks', 'certifications', 'careerInterest', 'targetRole', 'dailyLearningHours']
    const values = Object.fromEntries(Object.entries(req.body).filter(([key]) => allowed.includes(key)))
    if (req.body.name) await User.findByIdAndUpdate(req.userId, { name: req.body.name }, { runValidators: true })
    const profile = await StudentProfile.findOneAndUpdate({ user: req.userId }, { ...values, user: req.userId }, { upsert: true, new: true, runValidators: true })
    await User.findByIdAndUpdate(req.userId, { onboardingComplete: true })
    res.json({ success: true, data: { profile }, error: null })
  } catch (error) { next(error) }
})

const crudResource = (path, Model) => {
  app.get(`/api/${path}`, authorize, requireDatabase, async (req, res, next) => {
    try { res.json({ success: true, data: await Model.find({ user: req.userId }).sort({ createdAt: -1 }), error: null }) } catch (error) { next(error) }
  })
  app.post(`/api/${path}`, authorize, requireDatabase, async (req, res, next) => {
    try { res.status(201).json({ success: true, data: await Model.create({ ...req.body, user: req.userId }), error: null }) } catch (error) { next(error) }
  })
  app.put(`/api/${path}/:id`, authorize, requireDatabase, async (req, res, next) => {
    try {
      const updated = await Model.findOneAndUpdate(
        { _id: req.params.id, user: req.userId },
        { $set: req.body },
        { new: true, runValidators: true },
      )
      if (!updated) return res.status(404).json({ success: false, data: null, error: { code: 'NOT_FOUND', message: 'Resource not found' } })
      res.json({ success: true, data: updated, error: null })
    } catch (error) { next(error) }
  })
  app.delete(`/api/${path}/:id`, authorize, requireDatabase, async (req, res, next) => {
    try {
      const deleted = await Model.findOneAndDelete({ _id: req.params.id, user: req.userId })
      if (!deleted) return res.status(404).json({ success: false, data: null, error: { code: 'NOT_FOUND', message: 'Resource not found' } })
      res.json({ success: true, data: { id: deleted._id }, error: null })
    } catch (error) { next(error) }
  })
}
crudResource('academics', AcademicRecord)
crudResource('assessments', AcademicRecord)
crudResource('skills', Skill)
crudResource('projects', Project)
crudResource('certifications', Certification)
crudResource('achievements', Achievement)

const roleRequirements = {
  'backend developer': { 'Node.js': 85, 'REST APIs': 85, MongoDB: 75, Express: 75, Authentication: 80, Deployment: 70, DSA: 65 },
  'full-stack developer': { React: 80, 'Node.js': 80, JavaScript: 85, MongoDB: 70, 'REST APIs': 75, Git: 70, DSA: 60 },
  'data analyst': { SQL: 85, Python: 75, Pandas: 70, 'Data Visualization': 70, Excel: 65, Statistics: 75, Communication: 70 },
  'ai engineer': { Python: 90, 'Machine Learning': 85, 'Generative AI': 80, Pandas: 70, SQL: 60, DSA: 70, Communication: 60 },
  'frontend developer': { JavaScript: 85, React: 80, HTML: 75, CSS: 75, 'REST APIs': 60, Git: 70, 'Frontend Testing': 65 },
  'software engineer': { DSA: 80, Git: 75, 'REST APIs': 70, JavaScript: 65, Python: 65, 'Software Engineering': 80, 'System Design': 65 },
}

async function callPython(path, payload) {
  const baseUrl = process.env.PYTHON_ENGINE_URL || 'http://localhost:8000'
  const secret = process.env.INTERNAL_API_SECRET
  if (!secret) {
    throw new Error('INTERNAL_API_SECRET is not configured for Python analytics.')
  }
  const response = await axios.post(`${baseUrl}${path}`, payload, {
    timeout: 8000,
    headers: { 'X-Internal-Secret': secret },
  })
  return response.data
}

app.post('/api/academic-results/upload', authorize, requireDatabase, (req, res, next) => {
  resultUpload.single('file')(req, res, (error) => {
    if (error) return next(error)
    next()
  })
}, async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        data: null,
        error: { code: 'FILE_REQUIRED', message: 'Choose a marksheet to upload.' },
      })
    }
    const signature = req.file.buffer.subarray(0, 8)
    const validSignature = req.file.mimetype === 'application/pdf'
      ? req.file.buffer.subarray(0, 1024).includes(Buffer.from('%PDF-'))
      : req.file.mimetype === 'image/png'
        ? signature.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
        : signature.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
    if (!validSignature) {
      return res.status(415).json({
        success: false,
        data: null,
        error: { code: 'INVALID_FILE_CONTENT', message: 'The file contents do not match its file type.' },
      })
    }
    const documentHash = crypto.createHash('sha256').update(req.file.buffer).digest('hex')
    if (await AcademicResultImport.exists({ user: req.userId, documentHash })) {
      return res.status(409).json({
        success: false,
        data: null,
        error: { code: 'DUPLICATE_UPLOAD', message: 'This document has already been uploaded.' },
      })
    }

    const secret = process.env.INTERNAL_API_SECRET
    if (!secret) {
      return res.status(503).json({
        success: false,
        data: null,
        error: { code: 'DOCUMENT_SERVICE_NOT_CONFIGURED', message: 'Document processing is not configured.' },
      })
    }
    const filename = req.file.originalname.split(/[\\/]/).pop().replace(/[^\w.-]/g, '_').slice(0, 180)
    const form = new FormData()
    form.append('file', req.file.buffer, { filename, contentType: req.file.mimetype })
    const baseUrl = process.env.PYTHON_ENGINE_URL || 'http://localhost:8000'
    let response
    try {
      response = await axios.post(`${baseUrl}/api/v1/documents/extract`, form, {
        headers: { ...form.getHeaders(), 'X-Internal-Secret': secret },
        timeout: 35000,
        maxBodyLength: 10 * 1024 * 1024 + 1024,
        maxContentLength: 2 * 1024 * 1024,
      })
    } catch (error) {
      const status = error.response?.status || (error.code === 'ECONNABORTED' ? 504 : 502)
      const detail = error.response?.data?.detail
      return res.status(status).json({
        success: false,
        data: null,
        error: {
          code: detail?.code || (status === 504 ? 'DOCUMENT_PROCESSING_TIMEOUT' : 'DOCUMENT_SERVICE_ERROR'),
          message: detail?.message || (status === 504
            ? 'Document processing timed out. Please retry with a clearer or smaller document.'
            : 'The document processing service is unavailable. Please try again later.'),
        },
      })
    }

    let imported
    try {
      imported = await AcademicResultImport.create({
        user: req.userId,
        documentHash,
        filename,
        contentType: req.file.mimetype,
        size: req.file.size,
        documentId: response.data.document_id,
        extraction: response.data.result,
      })
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({
          success: false,
          data: null,
          error: { code: 'DUPLICATE_UPLOAD', message: 'This document has already been uploaded.' },
        })
      }
      throw error
    }
    res.status(201).json({
      success: true,
      data: {
        importId: imported._id,
        filename: imported.filename,
        contentType: imported.contentType,
        size: imported.size,
        extraction: imported.extraction,
        status: imported.status,
      },
      error: null,
    })
  } catch (error) { next(error) }
})

app.post('/api/academic-results/confirm', authorize, requireDatabase, async (req, res, next) => {
  let draft
  try {
    const { importId, extraction } = req.body || {}
    if (!mongoose.isValidObjectId(importId) || !extraction || typeof extraction !== 'object') {
      return res.status(400).json({
        success: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: 'A valid importId and reviewed extraction are required.' },
      })
    }
    draft = await AcademicResultImport.findOneAndUpdate(
      { _id: importId, user: req.userId, status: 'pending' },
      { $set: { status: 'confirming' } },
      { new: true },
    )
    if (!draft) {
      return res.status(404).json({
        success: false,
        data: null,
        error: { code: 'IMPORT_NOT_FOUND', message: 'This pending import was not found or was already confirmed.' },
      })
    }

    const {
      errors,
      semester,
      examName,
      subjects: normalized,
      reviewedExtraction,
    } = validateAcademicResult(extraction, draft.extraction)
    if (Object.keys(errors).length) {
      draft.status = 'pending'
      await draft.save()
      return res.status(400).json({
        success: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: 'Review the required fields and subject rows.', fields: errors },
      })
    }

    const sourceDocument = { filename: draft.filename, contentType: draft.contentType, size: draft.size }
    for (const item of normalized) {
      const filter = {
        user: req.userId,
        semester,
        subject: item.name,
        'assessments.sourceImport': { $ne: draft._id },
      }
      const assessment = {
        name: examName,
        obtained: item.obtained,
        maximum: item.maximum,
        assessedAt: draft.confirmedAt || new Date(),
        subjectCode: typeof item.subject.subject_code === 'string' ? item.subject.subject_code.trim().slice(0, 40) : null,
        grade: typeof item.subject.grade === 'string' ? item.subject.grade.trim().slice(0, 12) : null,
        credits: typeof item.subject.credits === 'number' && item.subject.credits >= 0 ? item.subject.credits : null,
        passStatus: ['pass', 'passed', 'fail', 'failed'].includes(item.subject.pass_status) ? item.subject.pass_status : null,
        sourceImport: draft._id,
        sourceDocument,
      }
      try {
        await AcademicRecord.updateOne(
          filter,
          {
            $setOnInsert: { user: req.userId, semester, subject: item.name, imported: true },
            $push: { assessments: assessment },
          },
          { upsert: true, runValidators: true },
        )
      } catch (error) {
        if (error.code !== 11000) throw error
        const alreadyAdded = await AcademicRecord.exists({
          user: req.userId,
          semester,
          subject: item.name,
          'assessments.sourceImport': draft._id,
        })
        if (!alreadyAdded) {
          await AcademicRecord.updateOne(
            { user: req.userId, semester, subject: item.name },
            { $push: { assessments: assessment } },
            { runValidators: true },
          )
        }
      }
    }

    draft.status = 'confirmed'
    draft.extraction = reviewedExtraction
    draft.confirmedAt = new Date()
    draft.expiresAt = undefined
    await draft.save()
    const records = await AcademicRecord.find({ user: req.userId, 'assessments.sourceImport': draft._id })
    const importData = draft.toObject()
    delete importData.documentHash
    res.status(201).json({
      success: true,
      data: { import: importData, records },
      error: null,
    })
  } catch (error) {
    if (draft && draft.status === 'confirming') {
      draft.status = 'pending'
      await draft.save().catch((saveError) => console.error('Unable to release academic import lock:', saveError.message))
    }
    next(error)
  }
})

app.get('/api/academic-results/history', authorize, requireDatabase, async (req, res, next) => {
  try {
    const history = await AcademicResultImport.find({ user: req.userId, status: 'confirmed' })
      .select('-documentHash -__v')
      .sort({ confirmedAt: -1 })
      .limit(50)
    res.json({ success: true, data: history, error: null })
  } catch (error) { next(error) }
})

app.delete('/api/academic-results/:id', authorize, requireDatabase, async (req, res, next) => {
  try {
    const imported = await AcademicResultImport.findOne({ _id: req.params.id, user: req.userId })
    if (!imported) {
      return res.status(404).json({
        success: false,
        data: null,
        error: { code: 'IMPORT_NOT_FOUND', message: 'Result import not found.' },
      })
    }
    if (imported.status === 'confirming') {
      return res.status(409).json({
        success: false,
        data: null,
        error: { code: 'IMPORT_IN_PROGRESS', message: 'This result is currently being imported.' },
      })
    }
    if (imported.status === 'confirmed') {
      const records = await AcademicRecord.find({ user: req.userId, 'assessments.sourceImport': imported._id })
      for (const record of records) {
        record.assessments = record.assessments.filter((assessment) => String(assessment.sourceImport) !== String(imported._id))
        if (record.imported && record.assessments.length === 0) await record.deleteOne()
        else await record.save()
      }
    }
    await imported.deleteOne()
    res.json({ success: true, data: { id: imported._id }, error: null })
  } catch (error) { next(error) }
})

app.get('/api/dashboard', authorize, requireDatabase, async (req, res, next) => {
  try {
    const [profile, academics, skills, projects, interviews, actionTasks, snapshots] = await Promise.all([
      StudentProfile.findOne({ user: req.userId }),
      AcademicRecord.find({ user: req.userId }),
      Skill.find({ user: req.userId }),
      Project.find({ user: req.userId }),
      InterviewSession.find({ user: req.userId }).sort({ createdAt: -1 }).limit(20),
      ActionTask.find({ user: req.userId }),
      ReadinessSnapshot.find({ user: req.userId }).sort({ createdAt: -1 }).limit(12),
    ])

    const subjects = academics.flatMap((record) => (record.assessments || []).map((assessment) => ({
      name: record.subject,
      marksObtained: assessment.obtained,
      marksMax: assessment.maximum,
      semester: record.semester,
    })))
    const assessmentRows = academics.flatMap((record) => (record.assessments || []).map((assessment) => ({
      score: assessment.obtained,
      maxScore: assessment.maximum,
      assessedAt: assessment.assessedAt || assessment.createdAt || record.createdAt,
    })))
    assessmentRows.sort((left, right) => new Date(left.assessedAt).getTime() - new Date(right.assessedAt).getTime())
    const projectRows = projects.map((project) => ({
      title: project.title,
      githubUrl: project.githubUrl,
      liveUrl: project.liveUrl,
      description: project.description,
      technologies: project.technologies,
    }))

    let academic = null
    let projectReadiness = null
    let interviewReadiness = null
    try {
      const [academicResult, projectResult, interviewResult] = await Promise.all([
        callPython('/api/v1/analytics/academic', { subjects, assessments: assessmentRows }),
        callPython('/api/v1/analytics/projects', { projects: projectRows }),
        callPython('/api/v1/analytics/interview', { sessions: interviews.map((item) => ({ score: item.score })) }),
      ])
      academic = academicResult
      projectReadiness = projectResult
      interviewReadiness = interviewResult
    } catch (error) {
      console.error('Python analytics request failed:', error.message)
      academic = null
    }

    const academicScore = academic?.average ?? null
    const technicalScore = skills.length ? Math.round(skills.reduce((sum, skill) => sum + skill.proficiency, 0) / skills.length) : null
    const projectScore = projectReadiness?.average ?? null
    const interviewScore = interviewReadiness?.average != null ? Math.round(interviewReadiness.average * 10) : null
    const weightAreas = { academic: academicScore, technical: technicalScore, projects: projectScore, interview: interviewScore, careerAlignment: profile?.targetRole ? 50 : null }
    const available = Object.entries(weightAreas).filter(([, value]) => value !== null)
    const weights = { academic: .20, technical: .30, projects: .20, interview: .20, careerAlignment: .10 }
    let overall = null
    if (available.length) {
      const presentWeight = available.reduce((sum, [key]) => sum + weights[key], 0)
      overall = Math.round(available.reduce((sum, [key, value]) => sum + value * (weights[key] / presentWeight), 0))
    }
    const coverage = Math.round(available.length / 5 * 100)
    const recentActivities = await ActivityLog.find({ user: req.userId }).sort({ createdAt: -1 }).limit(10)

    res.json({
      success: true,
      data: {
        overallReadiness: overall,
        coverage,
        areas: { academic: academicScore, technical: technicalScore, projects: projectScore, interview: interviewScore },
        academic,
        completedAssessments: assessmentRows.length,
        skills: skills.length,
        projects: projects.length,
        recentActivities,
        actionTasks: actionTasks.map((task) => ({ id: task._id, title: task.title, status: task.status, priority: task.priority })),
        progressOverTime: snapshots.map((snapshot) => ({ date: snapshot.createdAt, score: snapshot.overall })),
      },
      error: null,
    })
  } catch (error) { next(error) }
})

app.get('/api/skill-gaps', authorize, requireDatabase, async (req, res, next) => {
  try {
    const [profile, skills, projects, certifications, interviews] = await Promise.all([
      StudentProfile.findOne({ user: req.userId }),
      Skill.find({ user: req.userId }),
      Project.find({ user: req.userId }),
      Certification.find({ user: req.userId }),
      InterviewSession.find({ user: req.userId }),
    ])
    const role = (profile?.targetRole || 'Software Engineer').toLowerCase()
    const requirements = roleRequirements[role] || roleRequirements['software engineer']
    const evidence = skills.map((skill) => ({
      name: skill.name,
      score: Math.max(skill.proficiency || 0, skill.projectEvidence?.length ? 10 : 0),
      evidenceCount: skill.projectEvidence?.length || 0,
    }))
    let gaps
    try {
      gaps = await callPython('/api/v1/analytics/skill-gaps', { skills: evidence, roleRequirements: requirements })
    } catch (error) {
      console.error('Python skill-gap request failed:', error.message)
      gaps = {
        success: true,
        gaps: Object.entries(requirements).map(([name, required]) => {
          const saved = evidence.find((skill) => skill.name.toLowerCase() === name.toLowerCase())
          const current = saved?.score || 0
          return { name, current, required, gap: Math.max(0, required - current), status: current === 0 ? 'missing' : required - current >= 30 ? 'weak' : 'strong' }
        }),
      }
    }
    res.json({
      success: true,
      data: {
        targetRole: profile?.targetRole || 'Software Engineer',
        gaps: gaps.gaps || [],
        evidenceCoverage: { skills: skills.length, projects: projects.length, certifications: certifications.length, interviews: interviews.length },
      },
      error: null,
    })
  } catch (error) { next(error) }
})

app.get('/api/readiness', authorize, requireDatabase, async (req, res, next) => {
  try {
    const snapshots = await ReadinessSnapshot.find({ user: req.userId }).sort({ createdAt: -1 }).limit(24)
    res.json({ success: true, data: snapshots, error: null })
  } catch (error) { next(error) }
})

app.post('/api/readiness/calculate', authorize, requireDatabase, async (req, res, next) => {
  try {
    const [profile, academics, skills, projects, interviews] = await Promise.all([
      StudentProfile.findOne({ user: req.userId }),
      AcademicRecord.find({ user: req.userId }),
      Skill.find({ user: req.userId }),
      Project.find({ user: req.userId }),
      InterviewSession.find({ user: req.userId }),
    ])
    const academicScores = academics.flatMap((record) => (record.assessments || []).map((item) => item.maximum > 0 ? item.obtained / item.maximum * 100 : null)).filter((value) => value !== null)
    const academic = academicScores.length ? Math.round(academicScores.reduce((sum, value) => sum + value, 0) / academicScores.length) : null
    const technical = skills.length ? Math.round(skills.reduce((sum, skill) => sum + skill.proficiency, 0) / skills.length) : null
    const project = projects.length ? Math.round(projects.reduce((sum, item) => {
      const evidence = [item.githubUrl, item.liveUrl, item.description, item.technologies?.length, item.status === 'completed'].filter(Boolean).length
      return sum + evidence * 20
    }, 0) / projects.length) : null
    const interview = interviews.length ? Math.round(interviews.reduce((sum, item) => sum + item.score, 0) / interviews.length * 10) : null
    const careerAlignment = profile?.targetRole ? 60 : null
    const rawAreas = { academic, technical, projects, interview, careerAlignment }
    const weights = { academic: .20, technical: .30, projects: .20, interview: .20, careerAlignment: .10 }
    const present = Object.entries(rawAreas).filter(([, value]) => value !== null)
    const presentWeight = present.reduce((sum, [key]) => sum + weights[key], 0)
    const overall = present.length ? Math.round(present.reduce((sum, [key, value]) => sum + value * (weights[key] / presentWeight), 0)) : null
    const coverage = Math.round(present.length / 5 * 100)
    const snapshot = await ReadinessSnapshot.create({
      user: req.userId,
      overall: overall || 0,
      areas: rawAreas,
      weights,
      coverage,
      confidence: coverage >= 80 ? 'high' : coverage >= 40 ? 'medium' : 'low',
      explanation: 'Only areas with saved evidence contribute; weights are normalized across available areas.',
    })
    res.status(201).json({ success: true, data: snapshot, error: null })
  } catch (error) { next(error) }
})

const careerLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false })

app.post('/api/career/guidance', authorize, requireDatabase, careerLimiter, async (req, res, next) => {
  try {
    const [profile, skills, projects] = await Promise.all([
      StudentProfile.findOne({ user: req.userId }),
      Skill.find({ user: req.userId }),
      Project.find({ user: req.userId }),
    ])
    const targetRole = profile?.targetRole || 'General Software Career'
    const promptData = {
      targetRole,
      degree: profile?.degree || null,
      cgpa: profile?.cgpa ?? null,
      skills: skills.map((skill) => ({ name: skill.name, proficiency: skill.proficiency })),
      projectCount: projects.length,
      completedProjects: projects.filter((project) => project.status === 'completed').length,
    }
    const prompt = `Analyze this student data and provide practical career guidance. Return valid JSON only. Target role: ${targetRole}. Data: ${JSON.stringify(promptData)}.`
    const promptHash = crypto.createHash('sha256').update(prompt).digest('hex')
    const cached = await GeminiCache.findOne({ user: req.userId, promptHash, expiresAt: { $gt: new Date() } })
    if (cached) {
      return res.json({ success: true, data: { ...cached.response, source: 'cache' }, error: null })
    }

    const fallback = {
      roleSuitability: skills.length ? 'Build evidence in the target-role skills before claiming readiness.' : 'Start with a clear target role and add evidence-backed skills.',
      strengths: skills.slice(0, 3).map((skill) => skill.name),
      skillGaps: skills.filter((skill) => skill.proficiency < 70).map((skill) => skill.name).slice(0, 5),
      roadmap: [
        'Complete a role-aligned portfolio project',
        'Practice the highest-priority technical skills',
        'Prepare three structured interview answers',
      ],
      resumeSuggestions: [
        'Use measurable project outcomes',
        'Highlight technologies and ownership clearly',
        'Keep the experience section evidence-focused',
      ],
      weeklyPlan: ['Monday: focused skill study', 'Wednesday: project implementation', 'Friday: interview practice'],
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.json({ success: true, data: { ...fallback, source: 'rules', notice: 'Gemini is not configured; rule-based guidance is shown.' }, error: null })
    }

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
      const response = await ai.models.generateContent({
        model: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
        contents: prompt,
        config: {
          maxOutputTokens: 700,
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'object',
            properties: {
              roleSuitability: { type: 'string' },
              strengths: { type: 'array', items: { type: 'string' } },
              skillGaps: { type: 'array', items: { type: 'string' } },
              roadmap: { type: 'array', items: { type: 'string' } },
              resumeSuggestions: { type: 'array', items: { type: 'string' } },
              weeklyPlan: { type: 'array', items: { type: 'string' } },
            },
            required: ['roleSuitability', 'strengths', 'skillGaps', 'roadmap', 'resumeSuggestions', 'weeklyPlan'],
          },
        },
      })

      app.get('/api/roadmap', authorize, requireDatabase, async (req, res, next) => {
        try {
          const roadmap = await LearningRoadmap.findOne({ user: req.userId }).sort({ updatedAt: -1 })
          if (!roadmap) return res.json({ success: true, data: null, error: null })
          const roadmapObject = roadmap.toObject()
          const milestoneIds = roadmap.milestones.map((milestone) => milestone._id)
          const actionTasks = await ActionTask.find({
            user: req.userId,
            roadmapMilestoneId: { $in: milestoneIds },
          })
          const taskByMilestone = new Map(actionTasks.map((task) => [String(task.roadmapMilestoneId), task]))
          roadmapObject.milestones = roadmapObject.milestones.map((milestone) => {
            const task = taskByMilestone.get(String(milestone._id))
            return task ? { ...milestone, completed: task.status === 'done' } : milestone
          })
          res.json({ success: true, data: roadmapObject, error: null })
        } catch (error) { next(error) }
      })

      app.post('/api/roadmap/generate', authorize, requireDatabase, careerLimiter, async (req, res, next) => {
        try {
          const [profile, skills, projects, academics] = await Promise.all([
            StudentProfile.findOne({ user: req.userId }),
            Skill.find({ user: req.userId }),
            Project.find({ user: req.userId }),
            AcademicRecord.find({ user: req.userId }),
          ])
          const targetRole = profile?.targetRole || 'General Software Career'
          const academicScores = academics.flatMap((record) => (record.assessments || []).map((assessment) =>
            assessment.maximum > 0 ? Math.round((assessment.obtained / assessment.maximum) * 100) : 0))
          const promptData = {
            targetRole,
            degree: profile?.degree || null,
            cgpa: profile?.cgpa ?? null,
            academicAverage: academicScores.length ? Math.round(academicScores.reduce((sum, score) => sum + score, 0) / academicScores.length) : null,
            skills: skills.map((skill) => ({ name: skill.name, proficiency: skill.proficiency })),
            projects: projects.map((project) => ({ title: project.title, status: project.status, technologies: project.technologies })),
          }
          const prompt = `Create a practical 6-10 week learning roadmap for this student. Return valid JSON only with a milestones array. Keep milestones specific and evidence-based. Data: ${JSON.stringify(promptData)}`
          const promptHash = crypto.createHash('sha256').update(prompt).digest('hex')
          const cached = await GeminiCache.findOne({ user: req.userId, promptHash, expiresAt: { $gt: new Date() } })

          const fallbackMilestones = [
            { title: 'Build role foundations', description: `Review the core concepts needed for ${targetRole} and complete short practice exercises.`, durationWeeks: 2, priority: 'High', completed: false },
            { title: 'Complete an evidence project', description: 'Build and deploy one project that demonstrates the highest-priority skills.', durationWeeks: 3, priority: 'High', completed: false },
            { title: 'Strengthen weak areas', description: 'Target weak skills identified in your profile with focused exercises.', durationWeeks: 2, priority: 'Medium', completed: false },
            { title: 'Prepare interview proof', description: 'Create project talking points and practice technical and HR answers.', durationWeeks: 2, priority: 'Medium', completed: false },
          ]

          if (cached) {
            const saved = await LearningRoadmap.findOneAndUpdate(
              { user: req.userId },
              { user: req.userId, targetRole, source: 'cache', milestones: cached.response.milestones },
              { upsert: true, new: true },
            )
            return res.json({ success: true, data: { roadmap: saved, source: 'cache' }, error: null })
          }

          let milestones = fallbackMilestones
          let source = 'rules'
          if (process.env.GEMINI_API_KEY) {
            try {
              const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
              const response = await ai.models.generateContent({
                model: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
                contents: prompt,
                config: {
                  maxOutputTokens: 900,
                  responseMimeType: 'application/json',
                  responseSchema: {
                    type: 'object',
                    properties: {
                      milestones: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            title: { type: 'string' },
                            description: { type: 'string' },
                            durationWeeks: { type: 'number' },
                            priority: { type: 'string' },
                          },
                          required: ['title', 'description', 'durationWeeks', 'priority'],
                        },
                      },
                    },
                    required: ['milestones'],
                  },
                },
              })

              app.get('/api/interviews', authorize, requireDatabase, async (req, res, next) => {
                try {
                  const sessions = await InterviewSession.find({ user: req.userId }).sort({ createdAt: -1 }).limit(20)
                  res.json({ success: true, data: sessions, error: null })
                } catch (error) { next(error) }
              })

              app.post('/api/interviews/evaluate', authorize, requireDatabase, careerLimiter, async (req, res, next) => {
                try {
                  const { category, question, answer } = req.body
                  if (!category || !question || typeof answer !== 'string' || answer.trim().length < 5) {
                    return res.status(400).json({ success: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Category, question, and a meaningful answer are required' } })
                  }
                  const words = answer.trim().split(/\s+/).length
                  let evaluation = {
                    score: Math.min(10, Math.max(1, Math.round((Math.min(words, 120) / 120) * 6 + 2))),
                    correctness: words >= 40 ? 'Mostly relevant, with room for stronger technical precision.' : 'The answer is relevant but brief.',
                    missingConcepts: words < 40 ? ['Concrete examples', 'Technical trade-offs'] : [],
                    strengths: words >= 40 ? ['Clear explanation', 'Adequate answer length'] : ['Direct response'],
                    weaknesses: words < 40 ? ['Answer is too brief', 'Add measurable examples'] : ['Could include trade-offs'],
                    improvedAnswer: `Structure the answer with a brief definition, a concrete example, and a final trade-off or result.`,
                    suggestions: ['Use STAR for behavioral questions', 'Explain why, not only what', 'Keep the response concise'],
                  }
                  let source = 'rules'

                  if (process.env.GEMINI_API_KEY) {
                    try {
                      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
                      const prompt = `Evaluate this interview answer. Return valid JSON only. Category: ${category}. Question: ${question}. Answer: ${answer.slice(0, 3000)}`
                      const response = await ai.models.generateContent({
                        model: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
                        contents: prompt,
                        config: {
                          maxOutputTokens: 700,
                          responseMimeType: 'application/json',
                          responseSchema: {
                            type: 'object',
                            properties: {
                              score: { type: 'number' },
                              correctness: { type: 'string' },
                              missingConcepts: { type: 'array', items: { type: 'string' } },
                              strengths: { type: 'array', items: { type: 'string' } },
                              weaknesses: { type: 'array', items: { type: 'string' } },
                              improvedAnswer: { type: 'string' },
                              suggestions: { type: 'array', items: { type: 'string' } },
                            },
                            required: ['score', 'correctness', 'missingConcepts', 'strengths', 'weaknesses', 'improvedAnswer', 'suggestions'],
                          },
                        },
                      })
                      const parsed = JSON.parse(response.text)
                      evaluation = {
                        ...parsed,
                        score: Math.min(10, Math.max(0, Number(parsed.score) || 0)),
                      }
                      source = 'gemini'
                    } catch (error) {
                      console.error('Gemini interview evaluation failed:', error.message || 'Unknown Gemini error')
                    }
                  }
                  const session = await InterviewSession.create({ user: req.userId, category, question, answer: answer.trim(), ...evaluation, source })
                  res.status(201).json({ success: true, data: session, error: null })
                } catch (error) { next(error) }
              })
              const parsed = JSON.parse(response.text)
              if (!Array.isArray(parsed.milestones) || parsed.milestones.length === 0) throw new Error('Invalid roadmap JSON')
              milestones = parsed.milestones.map((milestone) => ({
                title: String(milestone.title).slice(0, 160),
                description: String(milestone.description).slice(0, 2000),
                durationWeeks: Math.min(52, Math.max(1, Number(milestone.durationWeeks) || 1)),
                priority: ['High', 'Medium', 'Low'].includes(milestone.priority) ? milestone.priority : 'Medium',
                completed: false,
              }))
              source = 'gemini'
              await GeminiCache.findOneAndUpdate(
                { user: req.userId, promptHash },
                { user: req.userId, promptHash, response: { milestones }, expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) },
                { upsert: true, new: true },
              )
            } catch (error) {
              console.error('Gemini roadmap generation failed:', error.message || 'Unknown Gemini error')
            }
          }
          const saved = await LearningRoadmap.findOneAndUpdate(
            { user: req.userId },
            { user: req.userId, targetRole, source, milestones },
            { upsert: true, new: true },
          )
          res.status(201).json({ success: true, data: { roadmap: saved, source }, error: null })
        } catch (error) { next(error) }
      })
      const parsed = JSON.parse(response.text)
      const valid = ['roleSuitability', 'strengths', 'skillGaps', 'roadmap', 'resumeSuggestions', 'weeklyPlan']
        .every((key) => parsed[key] !== undefined)
        && ['strengths', 'skillGaps', 'roadmap', 'resumeSuggestions', 'weeklyPlan'].every((key) => Array.isArray(parsed[key]))
      if (!valid) throw new Error('Invalid Gemini JSON response')
      await GeminiCache.findOneAndUpdate(
        { user: req.userId, promptHash },
        { user: req.userId, promptHash, response: parsed, expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) },
        { upsert: true, new: true },
      )
      res.json({ success: true, data: { ...parsed, source: 'gemini' }, error: null })
    } catch (error) {
      console.error('Gemini guidance generation failed:', error.message || 'Unknown Gemini error')
      const exhausted = /429|quota|rate/i.test(error.message || '')
      res.json({
        success: true,
        data: {
          ...fallback,
          source: 'rules',
          notice: exhausted ? 'Gemini quota is exhausted; rule-based guidance is shown.' : 'Gemini could not generate guidance; rule-based guidance is shown.',
        },
        error: null,
      })
    }
  } catch (error) { next(error) }
})

app.get('/api/roadmap', authorize, requireDatabase, async (req, res, next) => {
  try {
    const roadmap = await LearningRoadmap.findOne({ user: req.userId }).sort({ updatedAt: -1 })
    res.json({ success: true, data: roadmap || null, error: null })
  } catch (error) { next(error) }
})

app.post('/api/roadmap/generate', authorize, requireDatabase, careerLimiter, async (req, res, next) => {
  try {
    const [profile, skills, projects, academics] = await Promise.all([
      StudentProfile.findOne({ user: req.userId }),
      Skill.find({ user: req.userId }),
      Project.find({ user: req.userId }),
      AcademicRecord.find({ user: req.userId }),
    ])
    const targetRole = profile?.targetRole || 'General Software Career'
    const academicScores = academics.flatMap((record) => (record.assessments || []).map((assessment) =>
      assessment.maximum > 0 ? Math.round((assessment.obtained / assessment.maximum) * 100) : 0))
    const promptData = {
      targetRole,
      degree: profile?.degree || null,
      cgpa: profile?.cgpa ?? null,
      academicAverage: academicScores.length ? Math.round(academicScores.reduce((sum, score) => sum + score, 0) / academicScores.length) : null,
      skills: skills.map((skill) => ({ name: skill.name, proficiency: skill.proficiency })),
      projects: projects.map((project) => ({ title: project.title, status: project.status, technologies: project.technologies })),
    }
    let milestones = [
      { title: 'Build role foundations', description: `Review the core concepts needed for ${targetRole} and complete focused exercises.`, durationWeeks: 2, priority: 'High', completed: false },
      { title: 'Complete an evidence project', description: 'Build and deploy one project that demonstrates the highest-priority skills.', durationWeeks: 3, priority: 'High', completed: false },
      { title: 'Strengthen weak areas', description: 'Target weak skills identified in your profile with focused practice.', durationWeeks: 2, priority: 'Medium', completed: false },
      { title: 'Prepare interview proof', description: 'Create project talking points and practice technical and HR answers.', durationWeeks: 2, priority: 'Medium', completed: false },
    ]
    let source = 'rules'
    if (process.env.GEMINI_API_KEY) {
      try {
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
        const prompt = `Create a practical 6-10 week learning roadmap for this student. Return valid JSON only with a milestones array. Data: ${JSON.stringify(promptData)}`
        const response = await ai.models.generateContent({
          model: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
          contents: prompt,
          config: {
            maxOutputTokens: 900,
            responseMimeType: 'application/json',
            responseSchema: {
              type: 'object',
              properties: {
                milestones: { type: 'array', items: { type: 'object', properties: {
                  title: { type: 'string' }, description: { type: 'string' }, durationWeeks: { type: 'number' }, priority: { type: 'string' },
                }, required: ['title', 'description', 'durationWeeks', 'priority'] } },
              },
              required: ['milestones'],
            },
          },
        })
        const parsed = JSON.parse(response.text)
        if (!Array.isArray(parsed.milestones) || parsed.milestones.length === 0) throw new Error('Invalid roadmap JSON')
        milestones = parsed.milestones.map((milestone) => ({
          title: String(milestone.title).slice(0, 160),
          description: String(milestone.description).slice(0, 2000),
          durationWeeks: Math.min(52, Math.max(1, Number(milestone.durationWeeks) || 1)),
          priority: ['High', 'Medium', 'Low'].includes(milestone.priority) ? milestone.priority : 'Medium',
          completed: false,
        }))
        source = 'gemini'
      } catch (error) {
        console.error('Gemini roadmap generation failed:', error.message || 'Unknown Gemini error')
      }
    }
    const saved = await LearningRoadmap.findOneAndUpdate(
      { user: req.userId },
      { user: req.userId, targetRole, source, milestones },
      { upsert: true, new: true },
    )
    res.status(201).json({ success: true, data: { roadmap: saved, source }, error: null })
  } catch (error) { next(error) }
})

app.get('/api/interviews', authorize, requireDatabase, async (req, res, next) => {
  try {
    const sessions = await InterviewSession.find({ user: req.userId }).sort({ createdAt: -1 }).limit(20)
    res.json({ success: true, data: sessions, error: null })
  } catch (error) { next(error) }
})

app.post('/api/interviews/evaluate', authorize, requireDatabase, careerLimiter, async (req, res, next) => {
  try {
    const { category, question, answer } = req.body
    if (!category || !question || typeof answer !== 'string' || answer.trim().length < 5) {
      return res.status(400).json({ success: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Category, question, and a meaningful answer are required' } })
    }
    const words = answer.trim().split(/\s+/).length
    let evaluation = {
      score: Math.min(10, Math.max(1, Math.round((Math.min(words, 120) / 120) * 6 + 2))),
      correctness: words >= 40 ? 'Mostly relevant, with room for stronger technical precision.' : 'The answer is relevant but brief.',
      missingConcepts: words < 40 ? ['Concrete examples', 'Technical trade-offs'] : [],
      strengths: words >= 40 ? ['Clear explanation', 'Adequate answer length'] : ['Direct response'],
      weaknesses: words < 40 ? ['Answer is too brief', 'Add measurable examples'] : ['Could include trade-offs'],
      improvedAnswer: 'Structure the answer with a brief definition, a concrete example, and a final trade-off or result.',
      suggestions: ['Use STAR for behavioral questions', 'Explain why, not only what', 'Keep the response concise'],
    }
    let source = 'rules'
    if (process.env.GEMINI_API_KEY) {
      try {
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
        const prompt = `Evaluate this interview answer. Return valid JSON only. Category: ${category}. Question: ${question}. Answer: ${answer.slice(0, 3000)}`
        const response = await ai.models.generateContent({
          model: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
          contents: prompt,
          config: {
            maxOutputTokens: 700,
            responseMimeType: 'application/json',
          },
        })
        const parsed = JSON.parse(response.text)
        evaluation = { ...parsed, score: Math.min(10, Math.max(0, Number(parsed.score) || 0)) }
        source = 'gemini'
      } catch (error) {
        console.error('Gemini interview evaluation failed:', error.message || 'Unknown Gemini error')
      }
    }
    const session = await InterviewSession.create({ user: req.userId, category, question, answer: answer.trim(), ...evaluation, source })
    res.status(201).json({ success: true, data: session, error: null })
  } catch (error) { next(error) }
})

app.get('/api/action-plans', authorize, requireDatabase, async (req, res, next) => {
  try {
    const tasks = await ActionTask.find({ user: req.userId }).sort({ createdAt: -1 })
    res.json({ success: true, data: tasks, error: null })
  } catch (error) { next(error) }
})

app.post('/api/action-plans', authorize, requireDatabase, async (req, res, next) => {
  try {
    const task = await ActionTask.create({ ...req.body, user: req.userId })
    res.status(201).json({ success: true, data: task, error: null })
  } catch (error) { next(error) }
})

app.post('/api/action-plans/generate', authorize, requireDatabase, careerLimiter, async (req, res, next) => {
  try {
    const [profile, academics, skills, projects, roadmap, interviews, existingRoadmapTasks] = await Promise.all([
      StudentProfile.findOne({ user: req.userId }),
      AcademicRecord.find({ user: req.userId }),
      Skill.find({ user: req.userId }),
      Project.find({ user: req.userId }),
      LearningRoadmap.findOne({ user: req.userId }).sort({ updatedAt: -1 }),
      InterviewSession.find({ user: req.userId }).sort({ createdAt: -1 }).limit(10),
      ActionTask.find({ user: req.userId, roadmapMilestoneId: { $ne: null } }),
    ])
    const academicScores = academics.flatMap((record) => (record.assessments || []).map((assessment) =>
      assessment.maximum > 0 ? Math.round((assessment.obtained / assessment.maximum) * 100) : 0))
    const evidence = {
      targetRole: profile?.targetRole || 'General Software Career',
      degree: profile?.degree || null,
      cgpa: profile?.cgpa ?? null,
      academicAverage: academicScores.length ? Math.round(academicScores.reduce((sum, score) => sum + score, 0) / academicScores.length) : null,
      weakAcademics: academics.filter((record) => (record.assessments || []).some((assessment) => assessment.maximum > 0 && assessment.obtained / assessment.maximum < 0.6)).map((record) => record.subject),
      skills: skills.map((skill) => ({ name: skill.name, proficiency: skill.proficiency, experienceMonths: skill.experienceMonths })),
      projects: projects.map((project) => ({ title: project.title, status: project.status, technologies: project.technologies, githubUrl: Boolean(project.githubUrl), liveUrl: Boolean(project.liveUrl) })),
      roadmapMilestones: roadmap?.milestones?.map((milestone) => ({ title: milestone.title, description: milestone.description, priority: milestone.priority })) || [],
      interviewAverage: interviews.length ? Math.round((interviews.reduce((sum, session) => sum + session.score, 0) / interviews.length) * 10) / 10 : null,
    }
    let tasks = []
    let source = 'rules'

    if (roadmap?.milestones?.length) {
      tasks = createRoadmapActionTasks(roadmap, existingRoadmapTasks)
      source = 'roadmap'
    } else if (process.env.GEMINI_API_KEY) {
      try {
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
        const prompt = `Create 6 to 10 prioritized, executable action-plan tasks from ALL of this student evidence. Return valid JSON only. Evidence: ${JSON.stringify(evidence)}`
        const response = await ai.models.generateContent({
          model: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
          contents: prompt,
          config: {
            maxOutputTokens: 1000,
            responseMimeType: 'application/json',
            responseSchema: {
              type: 'object',
              properties: {
                tasks: { type: 'array', items: { type: 'object', properties: {
                  title: { type: 'string' },
                  description: { type: 'string' },
                  priority: { type: 'string' },
                  estimatedMinutes: { type: 'number' },
                }, required: ['title', 'description', 'priority', 'estimatedMinutes'] } },
              },
              required: ['tasks'],
            },
          },
        })
        const parsed = JSON.parse(response.text)
        if (!Array.isArray(parsed.tasks) || parsed.tasks.length === 0) throw new Error('Invalid action-plan JSON')
        tasks = parsed.tasks.map((task) => ({
          title: String(task.title).slice(0, 200),
          description: String(task.description).slice(0, 2000),
          priority: ['High', 'Medium', 'Low'].includes(task.priority) ? task.priority : 'Medium',
          status: 'todo',
          estimatedMinutes: Math.min(1440, Math.max(5, Number(task.estimatedMinutes) || 30)),
        }))
        source = 'gemini'
      } catch (error) {
        console.error('Gemini action-plan generation failed:', error.message || 'Unknown Gemini error')
      }
    }
    if (!tasks.length) {
      const weakSkills = evidence.skills.filter((skill) => skill.proficiency < 70).slice(0, 3)
      tasks = [
        { title: `Build a ${evidence.targetRole} portfolio project`, description: 'Use the saved roadmap and project portfolio evidence to complete one measurable end-to-end project.', priority: 'High', status: 'todo', estimatedMinutes: 240 },
        { title: 'Close the highest skill gaps', description: weakSkills.length ? `Practice ${weakSkills.map((skill) => skill.name).join(', ')} with focused exercises and evidence.` : 'Create evidence for the role requirements in the Skill Gap page.', priority: 'High', status: 'todo', estimatedMinutes: 90 },
        { title: 'Prepare technical interview answers', description: 'Practice questions and submit structured answers for every weak category.', priority: 'Medium', status: 'todo', estimatedMinutes: 60 },
      ]
      if (evidence.weakAcademics.length) tasks.unshift({ title: `Improve weak subjects: ${evidence.weakAcademics.join(', ')}`, description: 'Schedule focused revision and add a new assessment to verify improvement.', priority: 'High', status: 'todo', estimatedMinutes: 60 })
      if (evidence.projects.length === 0) tasks.push({ title: 'Add practical project evidence', description: 'Record a repository, technologies, contribution, and live deployment when available.', priority: 'Medium', status: 'todo', estimatedMinutes: 45 })
    }
    await ActionTask.deleteMany({ user: req.userId })
    const saved = await ActionTask.insertMany(tasks.map((task) => ({ ...task, user: req.userId })))
    res.status(201).json({ success: true, data: { tasks: saved, source, evidenceSummary: evidence }, error: null })
  } catch (error) { next(error) }
})

app.patch('/api/action-plans/:id', authorize, requireDatabase, async (req, res, next) => {
  try {
    const allowed = ['title', 'description', 'priority', 'status', 'estimatedMinutes', 'dueDate']
    const updates = Object.fromEntries(Object.entries(req.body).filter(([key]) => allowed.includes(key)))
    const task = await ActionTask.findOneAndUpdate({ _id: req.params.id, user: req.userId }, updates, { new: true, runValidators: true })
    if (!task) return res.status(404).json({ success: false, data: null, error: { code: 'NOT_FOUND', message: 'Action task not found' } })
    res.json({ success: true, data: task, error: null })
  } catch (error) { next(error) }
})

app.delete('/api/action-plans/:id', authorize, requireDatabase, async (req, res, next) => {
  try {
    const deleted = await ActionTask.findOneAndDelete({ _id: req.params.id, user: req.userId })
    if (!deleted) return res.status(404).json({ success: false, data: null, error: { code: 'NOT_FOUND', message: 'Action task not found' } })
    res.json({ success: true, data: { id: deleted._id }, error: null })
  } catch (error) { next(error) }
})

app.use((req, res) => res.status(404).json({
  success: false,
  data: null,
  error: { code: 'NOT_FOUND', message: `Route ${req.method} ${req.originalUrl} was not found` },
}))

app.use((err, _req, res, _next) => {
  const isMulterError = err instanceof multer.MulterError
  const status = err.status || (isMulterError ? err.code === 'LIMIT_FILE_SIZE' ? 413 : 400 : 500)
  const code = isMulterError
    ? err.code === 'LIMIT_FILE_SIZE' ? 'FILE_TOO_LARGE' : 'UPLOAD_ERROR'
    : err.code || 'INTERNAL_ERROR'
  const message = isMulterError && err.code === 'LIMIT_FILE_SIZE'
    ? 'The maximum upload size is 10 MB.'
    : err.message
  res.status(status).json({
    success: false,
    data: null,
    error: { code, message: status === 500 ? 'Unexpected server error' : message },
  })
})

async function start() {
  if (process.env.MONGODB_URI) {
    await mongoose.connect(process.env.MONGODB_URI)
    console.log('MongoDB connected')
  } else {
    console.warn('MONGODB_URI is not set; database-backed routes will not be available')
  }
  app.listen(port, () => console.log(`StudentPulse API listening on port ${port}`))
}

start().catch((error) => {
  console.error('Failed to start backend:', error.message)
  process.exit(1)
})
