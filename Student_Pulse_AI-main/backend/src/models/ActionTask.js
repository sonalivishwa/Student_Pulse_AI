import mongoose from 'mongoose'

const actionTaskSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  description: { type: String, trim: true, maxlength: 2000, default: '' },
  priority: { type: String, enum: ['High', 'Medium', 'Low'], default: 'Medium' },
  status: { type: String, enum: ['todo', 'in-progress', 'done'], default: 'todo' },
  estimatedMinutes: { type: Number, min: 5, max: 1440, default: 30 },
  roadmapMilestoneId: { type: mongoose.Schema.Types.ObjectId, default: null },
  roadmapOrder: { type: Number, min: 0 },
  roadmapDurationWeeks: { type: Number, min: 1, max: 52 },
  dueDate: { type: Date },
}, { timestamps: true })

export default mongoose.model('ActionTask', actionTaskSchema)
