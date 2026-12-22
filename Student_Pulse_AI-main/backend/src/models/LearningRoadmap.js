import mongoose from 'mongoose'

const milestoneSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, required: true, trim: true },
  durationWeeks: { type: Number, required: true, min: 1, max: 52 },
  priority: { type: String, enum: ['High', 'Medium', 'Low'], default: 'Medium' },
  completed: { type: Boolean, default: false },
}, { _id: true })

const roadmapSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  targetRole: { type: String, required: true, trim: true },
  source: { type: String, enum: ['gemini', 'rules', 'cache'], required: true },
  milestones: [milestoneSchema],
}, { timestamps: true })

export default mongoose.model('LearningRoadmap', roadmapSchema)
