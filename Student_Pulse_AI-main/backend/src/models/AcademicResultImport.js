import mongoose from 'mongoose'

const academicResultImportSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  documentHash: { type: String, required: true },
  filename: { type: String, required: true, trim: true },
  contentType: { type: String, required: true },
  size: { type: Number, required: true, min: 1 },
  documentId: { type: String, required: true },
  status: { type: String, enum: ['pending', 'confirming', 'confirmed'], default: 'pending', index: true },
  extraction: { type: mongoose.Schema.Types.Mixed, required: true },
  expiresAt: { type: Date, default: () => new Date(Date.now() + 24 * 60 * 60 * 1000) },
  confirmedAt: { type: Date, default: null },
}, { timestamps: true })

academicResultImportSchema.index({ user: 1, documentHash: 1 }, { unique: true })
academicResultImportSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })
academicResultImportSchema.index({ user: 1, status: 1, createdAt: -1 })

export default mongoose.model('AcademicResultImport', academicResultImportSchema)
