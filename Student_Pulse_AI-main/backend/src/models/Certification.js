import mongoose from 'mongoose'

const certificationSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 200 },
  provider: { type: String, trim: true, maxlength: 200 },
  issueDate: { type: Date },
  expiryDate: { type: Date },
  credentialUrl: { type: String, trim: true },
  relatedSkills: [{ type: String, trim: true }],
  verificationStatus: { type: String, enum: ['unverified', 'pending', 'verified'], default: 'unverified' },
}, { timestamps: true })

certificationSchema.index({ user: 1, name: 1 })
export default mongoose.model('Certification', certificationSchema)
