import mongoose from 'mongoose'

const achievementSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  organization: { type: String, trim: true, maxlength: 200 },
  type: { type: String, enum: ['achievement', 'extracurricular', 'activity'], default: 'achievement' },
  date: { type: Date },
  description: { type: String, trim: true, maxlength: 2000 },
  evidenceUrl: { type: String, trim: true },
  relatedSkills: [{ type: String, trim: true }],
}, { timestamps: true })

achievementSchema.index({ user: 1, date: -1 })
export default mongoose.model('Achievement', achievementSchema)
