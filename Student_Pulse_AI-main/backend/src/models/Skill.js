import mongoose from 'mongoose'

const skillSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true },
  category: { type: String, required: true },
  proficiency: { type: Number, required: true, min: 0, max: 100 },
  experienceMonths: { type: Number, default: 0, min: 0 },
  projectEvidence: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Project' }],
  certifications: [{ type: String, trim: true }],
}, { timestamps: true })

skillSchema.index({ user: 1, name: 1 }, { unique: true })
export default mongoose.model('Skill', skillSchema)
