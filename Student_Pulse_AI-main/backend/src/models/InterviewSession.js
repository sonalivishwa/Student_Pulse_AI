import mongoose from 'mongoose'

const interviewSessionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  category: { type: String, required: true, enum: ['HR', 'Technical', 'Python', 'Java', 'JavaScript', 'React', 'Node.js', 'DBMS', 'OS', 'CN', 'DSA', 'ML', 'GenAI'] },
  question: { type: String, required: true, trim: true },
  answer: { type: String, required: true, trim: true },
  score: { type: Number, required: true, min: 0, max: 10 },
  correctness: { type: String, required: true },
  missingConcepts: [{ type: String, trim: true }],
  strengths: [{ type: String, trim: true }],
  weaknesses: [{ type: String, trim: true }],
  improvedAnswer: { type: String, trim: true },
  suggestions: [{ type: String, trim: true }],
  source: { type: String, enum: ['gemini', 'rules'], required: true },
}, { timestamps: true })

export default mongoose.model('InterviewSession', interviewSessionSchema)
