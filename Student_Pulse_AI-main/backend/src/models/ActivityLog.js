import mongoose from 'mongoose'

const activityLogSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, required: true, enum: ['academic', 'skill', 'project', 'interview', 'action', 'career', 'profile'] },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true })

activityLogSchema.index({ user: 1, createdAt: -1 })
export default mongoose.model('ActivityLog', activityLogSchema)
