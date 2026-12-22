import mongoose from 'mongoose'

const profileSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  college: { type: String, trim: true, maxlength: 160 },
  degree: { type: String, trim: true, maxlength: 160 },
  semester: { type: Number, min: 1, max: 12 },
  cgpa: { type: Number, min: 0, max: 10 },
  skills: [{ type: String, trim: true }],
  languages: [{ type: String, trim: true }],
  frameworks: [{ type: String, trim: true }],
  certifications: [{ type: String, trim: true }],
  careerInterest: { type: String, trim: true, maxlength: 160 },
  targetRole: { type: String, trim: true, maxlength: 160 },
  dailyLearningHours: { type: Number, min: 0, max: 24 },
}, { timestamps: true })

export default mongoose.model('StudentProfile', profileSchema)
