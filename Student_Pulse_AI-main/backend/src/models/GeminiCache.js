import mongoose from 'mongoose'

const geminiCacheSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  promptHash: { type: String, required: true },
  response: { type: mongoose.Schema.Types.Mixed, required: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
}, { timestamps: true })

geminiCacheSchema.index({ user: 1, promptHash: 1 }, { unique: true })
export default mongoose.model('GeminiCache', geminiCacheSchema)
