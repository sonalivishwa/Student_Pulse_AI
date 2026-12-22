import mongoose from 'mongoose'

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  passwordHash: { type: String, select: false },
  googleSub: { type: String, unique: true, sparse: true },
  authProvider: { type: String, enum: ['password', 'google'], default: 'password' },
  role: { type: String, enum: ['student', 'admin'], default: 'student' },
  onboardingComplete: { type: Boolean, default: false },
  passwordResetTokenHash: { type: String, select: false },
  passwordResetExpiresAt: { type: Date, select: false },
}, { timestamps: true })

export default mongoose.model('User', userSchema)
