import mongoose from 'mongoose'

const assessmentSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  obtained: { type: Number, required: true, min: 0 },
  maximum: { type: Number, required: true, min: 0.01 },
  subjectCode: { type: String, trim: true, default: null },
  grade: { type: String, trim: true, default: null },
  credits: { type: Number, min: 0, default: null },
  passStatus: { type: String, enum: ['pass', 'passed', 'fail', 'failed'], default: null },
  assessedAt: { type: Date, default: Date.now },
  sourceImport: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademicResultImport', default: null },
  sourceDocument: {
    filename: { type: String, trim: true, default: null },
    contentType: { type: String, trim: true, default: null },
    size: { type: Number, min: 0, default: null },
  },
}, { _id: true })

const academicSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  semester: { type: Number, required: true, min: 1, max: 12 },
  subject: { type: String, required: true, trim: true },
  assessments: [assessmentSchema],
  imported: { type: Boolean, default: false },
}, { timestamps: true })

academicSchema.index({ user: 1, semester: 1, subject: 1 }, { unique: true })
export default mongoose.model('AcademicRecord', academicSchema)
