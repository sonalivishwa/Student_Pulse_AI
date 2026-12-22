import { useState } from 'react'
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  Clipboard,
  Download,
  Lightbulb,
  Sparkles,
  Target,
  TrendingUp,
  XCircle,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

export function EmptyState({ title, description, action, icon: Icon = Sparkles }) {
  return (
    <section className="ai-empty-state">
      <div className="empty-icon"><Icon size={20} /></div>
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action}
    </section>
  )
}

export function ErrorState({ title = 'Unable to complete analysis', message, onRetry }) {
  return (
    <section className="ai-error-state" role="alert">
      <XCircle size={20} />
      <div><h3>{title}</h3><p>{message || 'Please try again. No partial or invalid result is being shown.'}</p></div>
      {onRetry && <button type="button" className="btn btn-secondary" onClick={onRetry}>Try again</button>}
    </section>
  )
}

export function LoadingSkeleton({ variant = 'cards', rows = 3 }) {
  if (variant === 'chart') return (
    <div className="ai-skeleton chart-skeleton"><div className="skeleton-heading" /><div className="skeleton-chart" /></div>
  )
  return (
    <div className="ai-skeleton-grid">
      {Array.from({ length: rows }).map((_, index) => (
        <div className="ai-skeleton-card" key={index}>
          <div className="skeleton-kicker" /><div className="skeleton-title" /><div className="skeleton-line" />
          <div className="skeleton-line short" />
        </div>
      ))}
    </div>
  )
}

export function AIInsightCard({ eyebrow = 'AI INSIGHT', title, summary, source, children, onCopy }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    const text = typeof summary === 'string' ? summary : title || ''
    if (!text) return
    await navigator.clipboard?.writeText(text)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }
  return (
    <section className="ai-card ai-insight-card">
      <div className="ai-card-heading">
        <div><p className="ai-eyebrow"><Sparkles size={13} /> {eyebrow}</p><h2>{title}</h2></div>
        {(onCopy !== false) && <button type="button" className="copy-button" onClick={copy} aria-label="Copy insight">
          {copied ? <Check size={15} /> : <Clipboard size={15} />} {copied ? 'Copied' : 'Copy'}
        </button>}
      </div>
      {summary && <p className="ai-summary">{summary}</p>}
      {children}
      {source && <p className="ai-source">Source: {source}</p>}
    </section>
  )
}

export function ReadinessScoreCard({ title = 'Readiness', score, breakdown = [], summary }) {
  const safeScore = Number.isFinite(Number(score)) ? Math.max(0, Math.min(100, Number(score))) : null
  return (
    <section className="ai-card readiness-card">
      <div>
        <p className="ai-eyebrow">READINESS SCORE</p>
        <h2>{title}</h2>
        {summary && <p className="ai-summary">{summary}</p>}
      </div>
      <div className="readiness-score-ring" style={{ '--score': `${(safeScore || 0) * 3.6}deg` }}>
        <strong>{safeScore ?? '—'}</strong><span>/100</span>
      </div>
      {breakdown.length > 0 && (
        <div className="readiness-breakdown">
          {breakdown.map((item) => (
            <div className="breakdown-row" key={item.label}>
              <div><span>{item.label}</span><strong>{item.value ?? '—'}{item.value !== null && item.value !== undefined ? '%' : ''}</strong></div>
              <div className="progress"><span style={{ width: `${item.value || 0}%` }} /></div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

export function RecommendationCard({ title, items = [], priority, icon: Icon = Lightbulb }) {
  if (!items.length && !title) return null
  return (
    <section className="ai-card recommendation-card">
      <div className="subcard-heading"><span className="subcard-icon"><Icon size={17} /></span><h2>{title}</h2>{priority && <b className={`priority priority-${String(priority).toLowerCase()}`}>{priority}</b>}</div>
      {items.length ? <ul>{items.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}</ul> : <p className="muted">No recommendations identified.</p>}
    </section>
  )
}

export function SkillAnalysisCard({ skill }) {
  if (!skill) return null
  const proficiency = Math.max(0, Math.min(100, Number(skill.proficiency) || 0))
  return (
    <section className="ai-card skill-analysis-card">
      <div className="skill-heading"><div><h3>{skill.name}</h3><p>{skill.category || 'Technical skill'} · {skill.experienceMonths || 0} months</p></div><strong>{proficiency}%</strong></div>
      <div className="progress"><span style={{ width: `${proficiency}%` }} /></div>
      {skill.projectEvidence?.length > 0 && <p className="evidence-text"><CheckCircle2 size={14} /> Evidence in {skill.projectEvidence.length} project{skill.projectEvidence.length === 1 ? '' : 's'}</p>}
    </section>
  )
}

export function SkillGapCard({ name, current, required, status, evidence, recommendation }) {
  const gap = Math.max(0, (Number(required) || 0) - (Number(current) || 0))
  return (
    <section className="ai-card skill-gap-card">
      <div className="skill-heading"><div><h3>{name}</h3><p>{status || 'Skill gap'}</p></div><strong>{gap} pts</strong></div>
      <div className="gap-values"><span>Current {current || 0}%</span><span>Required {required || 0}%</span></div>
      <div className="progress"><span className={String(status).toLowerCase() === 'strong' ? 'progress-strong' : 'progress-missing'} style={{ width: `${Math.min(100, Number(current) || 0)}%` }} /></div>
      <p className="muted">{evidence ? `${evidence} project evidence record(s)` : 'No project evidence recorded'}</p>
      {recommendation && <p className="gap-recommendation">{recommendation}</p>}
    </section>
  )
}

export function ActionPlanCard({ task, onStatusChange, onDelete }) {
  const [open, setOpen] = useState(false)
  const effort = task.roadmapMilestoneId
    ? `${task.roadmapDurationWeeks} week${task.roadmapDurationWeeks === 1 ? '' : 's'}`
    : `${task.estimatedMinutes || 30} min`
  return (
    <section className={`ai-card action-card ${task.status === 'done' ? 'action-done' : ''}`}>
      <div className="action-card-heading">
        <button type="button" className="action-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
          <span className={task.status === 'done' ? 'task-check checked' : 'task-check'}>{task.status === 'done' && <Check size={14} />}</span>
          <span><h3>{task.title}</h3><small>{task.priority} priority · {effort}</small></span>
          <ChevronDown size={16} className={open ? 'chevron-open' : ''} />
        </button>
      </div>
      {open && <p className="action-description">{task.description || 'No description provided.'}</p>}
      <div className="action-controls">
        <select value={task.status} onChange={(event) => onStatusChange?.(task, event.target.value)} aria-label={`Status for ${task.title}`}>
          <option value="todo">To do</option><option value="in-progress">In progress</option><option value="done">Done</option>
        </select>
        {onDelete && <button type="button" className="icon-text-button" onClick={() => onDelete(task)}>Remove</button>}
      </div>
    </section>
  )
}

export function InterviewFeedbackCard({ result }) {
  if (!result) return null
  const downloadAnswer = () => {
    const text = [
      `Interview evaluation: ${result.score}/10`,
      `Overall: ${result.correctness || ''}`,
      `Strengths: ${(result.strengths || []).join('; ')}`,
      `Weaknesses: ${(result.weaknesses || []).join('; ')}`,
      `Improved answer: ${result.improvedAnswer || ''}`,
    ].join('\n')
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'interview-feedback.txt'
    anchor.click()
    URL.revokeObjectURL(url)
  }
  return (
    <section className="ai-card interview-feedback">
      <div className="feedback-heading">
        <div><p className="ai-eyebrow">INTERVIEW EVALUATION</p><h2>Performance feedback</h2></div>
        <div className="feedback-score"><strong>{result.score}</strong><span>/10</span></div>
      </div>
      <p className="ai-summary">{result.correctness}</p>
      <div className="feedback-grid">
        <div><h3><CheckCircle2 size={16} /> Strengths</h3>{(result.strengths || []).length ? <ul>{result.strengths.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="muted">None identified</p>}</div>
        <div><h3><AlertCircle size={16} /> Weaknesses</h3>{(result.weaknesses || []).length ? <ul>{result.weaknesses.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="muted">None identified</p>}</div>
      </div>
      {result.improvedAnswer && <div className="improved-answer"><h3>Improved answer</h3><p>{result.improvedAnswer}</p></div>}
      {result.suggestions?.length > 0 && <div className="follow-up-list"><h3>Follow-up actions</h3>{result.suggestions.map((item) => <p key={item}>{item}</p>)}</div>}
      <button type="button" className="copy-button feedback-download" onClick={downloadAnswer}><Download size={15} /> Download feedback</button>
    </section>
  )
}

export function AcademicInsightCard({ records = [] }) {
  const subjectScores = records.map((record) => {
    const assessments = record.assessments || []
    const scores = assessments.map((item) => item.maximum > 0 ? (item.obtained / item.maximum) * 100 : null).filter((value) => value !== null)
    return { subject: record.subject, score: scores.length ? Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length) : null }
  }).filter((item) => item.score !== null)
  if (!subjectScores.length) return null
  const strong = subjectScores.filter((item) => item.score >= 70).sort((a, b) => b.score - a.score)
  const weak = subjectScores.filter((item) => item.score < 70).sort((a, b) => a.score - b.score)
  return (
    <section className="ai-card academic-card">
      <div className="subcard-heading"><span className="subcard-icon"><TrendingUp size={17} /></span><h2>Academic insight</h2></div>
      <div className="academic-columns">
        <div><h3>Strong subjects</h3>{strong.length ? strong.map((item) => <p key={item.subject}><b>{item.subject}</b><span>{item.score}%</span></p>) : <p className="muted">No subject above 70% yet.</p>}</div>
        <div><h3>Areas to improve</h3>{weak.length ? weak.map((item) => <p key={item.subject}><b>{item.subject}</b><span>{item.score}%</span></p>) : <p className="muted">No subject below 70%.</p>}</div>
      </div>
    </section>
  )
}

export function ProjectAnalysisCard({ project, evaluation }) {
  if (!project) return null
  return (
    <section className="ai-card project-analysis-card">
      <div className="feedback-heading"><div><p className="ai-eyebrow">PROJECT ANALYSIS</p><h2>{project.title}</h2></div>{evaluation && <div className="feedback-score"><strong>{evaluation.score}</strong><span>/100</span></div>}</div>
      <p className="ai-summary">{project.description}</p>
      <div className="project-meta"><span>{project.status}</span><span>{project.technologies?.join(', ') || 'No technologies listed'}</span></div>
      {evaluation && <div className="feedback-grid">
        <div><h3>Strengths</h3>{evaluation.strengths.length ? <ul>{evaluation.strengths.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="muted">No strong factors yet</p>}</div>
        <div><h3>Missing elements</h3>{evaluation.improvements.length ? <ul>{evaluation.improvements.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="muted">No major gaps detected</p>}</div>
      </div>}
    </section>
  )
}

export function PerformanceChart({ title, data = [], type = 'line', xKey = 'name', series = [{ key: 'value', name: 'Value', color: '#7957f5' }] }) {
  if (!data.length) return <section className="ai-card chart-card"><h2>{title}</h2><EmptyState title="No chart data" description="Data will appear when real records are available." /></section>
  const Chart = type === 'bar' ? BarChart : type === 'radar' ? RadarChart : LineChart
  const horizontalBars = type === 'bar'
  return (
    <section className="ai-card chart-card">
      <div className="subcard-heading"><span className="subcard-icon"><Target size={17} /></span><h2>{title}</h2></div>
      <div className="ai-chart-frame">
        <ResponsiveContainer width="100%" height="100%">
          <Chart
            data={data}
            layout={horizontalBars ? 'vertical' : undefined}
            margin={horizontalBars ? { top: 8, right: 36, bottom: 8, left: 4 } : { top: 12, right: 12, bottom: 8, left: -12 }}
          >
            {type === 'radar'
              ? <PolarGrid stroke="#e8e5ef" />
              : <CartesianGrid stroke="#ece9f3" strokeDasharray="3 3" vertical={horizontalBars} />}
            {horizontalBars
              ? <XAxis
                  type="number"
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  tickFormatter={(value) => `${value}%`}
                  tick={{ fill: '#7b8293', fontSize: 11 }}
                />
              : type === 'radar'
                ? <PolarAngleAxis dataKey={xKey} tick={{ fill: '#697187', fontSize: 10 }} />
                : <XAxis dataKey={xKey} tick={{ fill: '#7b8293', fontSize: 11 }} />}
            {type !== 'radar' && (horizontalBars
              ? <YAxis
                  type="category"
                  dataKey={xKey}
                  width={136}
                  tick={{ fill: '#697187', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />
              : <YAxis
                  domain={[0, 100]}
                  tickFormatter={(value) => `${value}%`}
                  tick={{ fill: '#7b8293', fontSize: 11 }}
                />)}
            <Tooltip formatter={(value, name) => [`${value}%`, name]} />
            {series.map((item) => type === 'bar'
              ? <Bar key={item.key} dataKey={item.key} name={item.name} fill={item.color} maxBarSize={30} radius={[0, 5, 5, 0]}>
                  {series.length === 1 && <LabelList dataKey={item.key} position="right" formatter={(value) => `${value}%`} fill="#51456f" fontSize={11} />}
                </Bar>
              : type === 'radar'
                ? <Radar key={item.key} dataKey={item.key} name={item.name} stroke={item.color} fill={item.color} fillOpacity={0.18} />
                : <Line key={item.key} type="monotone" dataKey={item.key} name={item.name} stroke={item.color} strokeWidth={2.5} dot={{ r: 3 }} />)}
          </Chart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}

export function AIResponseRenderer({ data, type = 'insight', loading = false, error = '', emptyTitle = 'No analysis yet' }) {
  if (loading) return <LoadingSkeleton />
  if (error) return <ErrorState message={error} />
  if (!data) return <EmptyState title={emptyTitle} description="Generate a new analysis to see your evidence-based result." />

  const parse = (value) => {
    if (typeof value !== 'string') return value
    try { return JSON.parse(value) } catch { return value }
  }
  const normalized = parse(data)
  if (typeof normalized === 'string') return (
    <section className="ai-card markdown-output">
      {normalized.split(/\n{2,}/).filter(Boolean).map((paragraph, index) => <p key={index}>{paragraph.replace(/^[-*]\s*/, '')}</p>)}
    </section>
  )
  if (type === 'career') {
    return (
      <div className="career-output">
        <AIInsightCard title="Role suitability" summary={normalized.roleSuitability} source={normalized.source || undefined}>
          <div className="insight-columns">
            <RecommendationCard title="Strengths" items={normalized.strengths} />
            <RecommendationCard title="Priority skill gaps" items={normalized.skillGaps} priority="High" />
          </div>
        </AIInsightCard>
        <div className="insight-columns">
          <RecommendationCard title="Career roadmap" items={normalized.roadmap} icon={Target} />
          <RecommendationCard title="Resume suggestions" items={normalized.resumeSuggestions} />
          <RecommendationCard title="Weekly plan" items={normalized.weeklyPlan} />
        </div>
      </div>
    )
  }
  return <AIInsightCard title="AI analysis" summary={typeof normalized?.summary === 'string' ? normalized.summary : undefined}>{typeof normalized === 'object' && !Array.isArray(normalized) && Object.entries(normalized).map(([key, value]) => <RecommendationCard key={key} title={key.replace(/([A-Z])/g, ' $1')} items={Array.isArray(value) ? value : [typeof value === 'string' ? value : '']} />)}</AIInsightCard>
}
