import mongoose from 'mongoose'

const readinessSnapshotSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  overall: { type: Number, required: true, min: 0, max: 100 },
  areas: { academic: Number, technical: Number, projects: Number, interview: Number, careerAlignment: Number },
  weights: { academic: Number, technical: Number, projects: Number, interview: Number, careerAlignment: Number },
  coverage: { type: Number, min: 0, max: 100 },
  confidence: { type: String, enum: ['low', 'medium', 'high'] },
  explanation: { type: String, trim: true, maxlength: 2000 },
}, { timestamps: true })

readinessSnapshotSchema.index({ user: 1, createdAt: -1 })
export default mongoose.model('ReadinessSnapshot', readinessSnapshotSchema)
