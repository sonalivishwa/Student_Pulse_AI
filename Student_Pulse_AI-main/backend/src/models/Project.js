import mongoose from 'mongoose'

const projectSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, required: true, trim: true, maxlength: 4000 },
  githubUrl: { type: String, trim: true },
  liveUrl: { type: String, trim: true },
  technologies: [{ type: String, trim: true }],
  category: { type: String, trim: true },
  contribution: { type: String, trim: true, maxlength: 2000 },
  skillsDemonstrated: [{ type: String, trim: true }],
  status: { type: String, enum: ['planned', 'in-progress', 'completed'], default: 'planned' },
}, { timestamps: true })

export default mongoose.model('Project', projectSchema)
