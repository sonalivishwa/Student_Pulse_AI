import { useEffect, useRef, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart,
  Bar,
  CartesianGrid,
  Legend,
  Radar,
  RadarChart,
  PolarAngleAxis,
  PolarGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Activity, Bell, BriefcaseBusiness, ChevronLeft, CircleUserRound, ExternalLink, Github,
  GraduationCap, LayoutDashboard, Menu, MessageSquareText, Moon, NotebookTabs,
  Search, Settings, Sparkles, Target, X,
} from 'lucide-react'
import {
  AcademicInsightCard,
  AIResponseRenderer,
  ActionPlanCard,
  ErrorState,
  EmptyState as AIEmptyState,
  InterviewFeedbackCard,
  LoadingSkeleton,
  PerformanceChart,
  ProjectAnalysisCard,
  ReadinessScoreCard,
  SkillAnalysisCard,
  SkillGapCard,
} from './components/AIOutput'
import { apiRequest } from './api'
import ResultUpload from './components/ResultUpload'

const navItems = [
  ['Dashboard', '/dashboard', LayoutDashboard],
  ['Profile', '/profile', CircleUserRound],
  ['Academics', '/academics', GraduationCap],
  ['Technical Skills', '/skills', Target],
  ['Skill Gaps', '/skill-gaps', Activity],
  ['Projects', '/projects', BriefcaseBusiness],
  ['Career Guidance', '/career', Sparkles],
  ['Interviews', '/interview', MessageSquareText],
  ['Learning Roadmap', '/roadmap', NotebookTabs],
  ['Action Plans', '/plans', Target],
  ['Readiness', '/readiness', Activity],
  ['Notifications', '/notifications', Bell],
]

function Button({ children, variant = 'primary', className = '', ...props }) {
  return <button className={`btn btn-${variant} ${className}`} {...props}>{children}</button>
}

function Card({ children, className = '' }) {
  return <section className={`glass-card ${className}`}>{children}</section>
}

function PageHeader({ title, subtitle, action }) {
  return <div className="page-header"><div><p className="eyebrow">STUDENTPULSE</p><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{action}</div>
}

function EmptyState({ title, description, action }) {
  return <Card className="empty-state"><div className="empty-icon"><Sparkles size={20} /></div><h3>{title}</h3><p>{description}</p>{action}</Card>
}

function getSafeExternalUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return null
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

function getTimeGreeting(date = new Date()) {
  const hour = date.getHours()
  if (hour >= 5 && hour < 12) return 'Good morning'
  if (hour >= 12 && hour < 17) return 'Good afternoon'
  if (hour >= 17 && hour < 21) return 'Good evening'
  return 'Good night'
}

function Shell() {
  const [open, setOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const title = navItems.find((item) => item[1] === location.pathname)?.[0] || 'StudentPulse'

  return (
    <div className="app-shell">
      {open && <button className="scrim" aria-label="Close navigation" onClick={() => setOpen(false)} />}
      <aside className={`sidebar ${open ? 'open' : ''} ${collapsed ? 'collapsed' : ''}`}>
        <div className="brand-row">
          <button className="brand" onClick={() => navigate('/dashboard')}><span className="brand-mark">S</span>{!collapsed && <span>StudentPulse</span>}</button>
          <button className="icon-button close-nav" onClick={() => setOpen(false)} aria-label="Close menu"><X size={18} /></button>
        </div>
        <nav aria-label="Primary navigation">
          {navItems.map(([label, path, Icon]) => (
            <button key={path} className={`nav-item ${location.pathname === path ? 'active' : ''}`} onClick={() => { navigate(path); setOpen(false) }} title={collapsed ? label : undefined}>
              <Icon size={18} /><span>{label}</span>
            </button>
          ))}
        </nav>
        <button className="collapse-button" onClick={() => setCollapsed(!collapsed)} aria-label="Collapse sidebar"><ChevronLeft size={17} className={collapsed ? 'rotate' : ''} /></button>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <button className="icon-button menu-button" onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={19} /></button>
          <div className="search"><Search size={16} /><input aria-label="Search" placeholder="Search your workspace" /></div>
          <span className="topbar-context">{title}</span>
          <button className="icon-button" aria-label="Notifications" onClick={() => navigate('/notifications')}><Bell size={18} /></button>
          <button className="icon-button" aria-label="Settings" onClick={() => navigate('/settings')}><Settings size={18} /></button>
        </header>
        <main className="content"><Routes>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/academics" element={<AcademicsPage />} />
          <Route path="/skills" element={<SkillsPage />} />
          <Route path="/skill-gaps" element={<SkillGapsPage />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/project-evaluation" element={<Navigate to="/projects" replace />} />
          <Route path="/career" element={<CareerGuidancePage />} />
          <Route path="/interview" element={<InterviewPage />} />
          <Route path="/interview-results" element={<ModulePage module="Interview Results" description="Review completed interview sessions and suggestions." />} />
          <Route path="/roadmap" element={<LearningRoadmapPage />} />
          <Route path="/plans" element={<ActionPlansPage />} />
          <Route path="/readiness" element={<ReadinessPage />} />
          <Route path="/notifications" element={<ModulePage module="Notifications" description="No unread notifications." />} />
          <Route path="/design-system" element={<DesignSystem />} />
          <Route path="/404" element={<ModulePage module="Page Not Found" description="The requested page does not exist." />} />
          <Route path="*" element={<Navigate to="/404" replace />} />
        </Routes></main>
      </div>
    </div>
  )
}

function Dashboard() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [greeting, setGreeting] = useState(() => getTimeGreeting())
  const [profile, setProfile] = useState(null)
  const [academicRecords, setAcademicRecords] = useState([])
  const [skills, setSkills] = useState([])
  const [projects, setProjects] = useState([])

  useEffect(() => {
    const intervalId = window.setInterval(() => setGreeting(getTimeGreeting()), 60_000)
    return () => window.clearInterval(intervalId)
  }, [])

  useEffect(() => {
    const token = localStorage.getItem('studentpulse_token')
    if (!token) {
      setLoading(false)
      return
    }
    const api = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'
    const headers = { Authorization: `Bearer ${token}` }
    Promise.all([
      fetch(`${api}/profile`, { headers }).then((response) => response.json()),
      fetch(`${api}/academics`, { headers }).then((response) => response.json()),
      fetch(`${api}/skills`, { headers }).then((response) => response.json()),
      fetch(`${api}/projects`, { headers }).then((response) => response.json()),
    ]).then(([profileResult, academicResult, skillResult, projectResult]) => {
      if (profileResult.success) setProfile(profileResult.data.profile)
      if (academicResult.success) setAcademicRecords(academicResult.data)
      if (skillResult.success) setSkills(skillResult.data)
      if (projectResult.success) setProjects(projectResult.data)
    }).catch(() => {
      setProfile(null)
      setAcademicRecords([])
      setSkills([])
      setProjects([])
    }).finally(() => setLoading(false))
  }, [])

  const academicScores = academicRecords.flatMap((record) =>
    (record.assessments || []).map((assessment) =>
      assessment.maximum > 0 ? (assessment.obtained / assessment.maximum) * 100 : 0))
  const academic = academicScores.length
    ? Math.round(academicScores.reduce((sum, score) => sum + score, 0) / academicScores.length)
    : Math.round(profile?.cgpa ? (profile.cgpa / 10) * 100 : 0)
  const technical = skills.length
    ? Math.round(skills.reduce((sum, skill) => sum + skill.proficiency, 0) / skills.length)
    : 0
  const project = projects.length
    ? Math.min(100, Math.round(projects.reduce((sum, item) => {
      const evidence = [
        item.githubUrl,
        item.liveUrl,
        item.description,
        item.technologies?.length,
        item.status === 'completed',
      ].filter(Boolean).length
      return sum + evidence * 20
    }, 0) / projects.length))
    : 0
  const overall = academicScores.length || skills.length || projects.length
    ? Math.round((academic * 0.35) + (technical * 0.30) + (project * 0.35))
    : null
  const hasData = Boolean(profile || academicRecords.length || skills.length || projects.length)

  if (loading) {
    return <><PageHeader title="Loading dashboard" subtitle="Fetching your latest student data." /><div className="metric-grid">{[1,2,3,4,5].map((item) => <Card className="metric" key={item}><div className="skeleton-line" /></Card>)}</div></>
  }

  return <>
    <PageHeader
      title={greeting}
      subtitle={profile ? `Target role: ${profile.targetRole || 'Not set'}` : 'Your readiness overview is waiting for your real profile data.'}
      action={<div className="dashboard-header-actions"><Button variant="secondary" onClick={() => navigate('/academics')}><GraduationCap size={16} /> Academic performance</Button><Button onClick={() => navigate('/onboarding')}>{profile ? 'Edit profile' : 'Complete profile'}</Button></div>}
    />
    <div className="metric-grid">
      {[['Overall readiness', overall], ['Academics', academic || null], ['Technical skills', technical || null], ['Projects', project || null], ['Interview readiness', null]].map(([label, value]) =>
        <Card className="metric" key={label}><p>{label}</p><strong>{value === null ? '—' : `${value}%`}</strong><div className="progress"><span style={{ width: `${value || 0}%` }} /></div></Card>)}
    </div>
    <div className="dashboard-grid">
      <Card><h2>Readiness profile</h2>{hasData ? <div className="dashboard-list"><p><span>Academic</span><b>{academic}%</b></p><p><span>Technical</span><b>{technical}%</b></p><p><span>Projects</span><b>{project}%</b></p></div> : <EmptyState title="No readiness data" description="Add academic records, skills, projects, and interviews to calculate your score." />}</Card>
      <Card><h2>Recommended actions</h2>{skills.length ? <div className="dashboard-list">{skills.slice().sort((a, b) => a.proficiency - b.proficiency).slice(0, 4).map((skill) => <p key={skill._id}><span>{skill.name}</span><b>{skill.proficiency}%</b></p>)}</div> : <EmptyState title="No actions generated" description="Add a skill with proficiency and evidence to generate priorities." />}</Card>
    </div>
  </>
}

function ModulePage({ module, description }) {
  return <>
    <PageHeader title={module} subtitle={description} />
    <EmptyState title={`Add your first ${module.toLowerCase()}`} description="There is no data yet. Start with one record to build your profile." action={<Button>Add record</Button>} />
  </>
}

function Onboarding() {
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', college: '', degree: '', semester: '', cgpa: '', careerInterest: '', targetRole: '' })
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(false)
  const update = (event) => setForm({ ...form, [event.target.name]: event.target.value })
  return <>
    <PageHeader title="Complete your profile" subtitle="This information will personalize your roadmap and readiness analysis." />
    <Card className="form-card">
      <form onSubmit={async (event) => {
        event.preventDefault()
        setLoading(true)
        setStatus('')
        try {
          const token = localStorage.getItem('studentpulse_token')
          const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000/api'}/profile`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({
              ...form,
              semester: form.semester ? Number(form.semester) : undefined,
              cgpa: form.cgpa ? Number(form.cgpa) : undefined,
            }),
          })
          const result = await response.json()
          if (!response.ok) throw new Error(result.error?.message || 'Unable to save profile')
          setStatus('Profile saved successfully.')
          navigate('/dashboard')
        } catch (error) {
          setStatus(error.message)
        } finally {
          setLoading(false)
        }
      }}>
        <div className="form-grid">
          {[
            ['name', 'Full name', 'text'], ['college', 'College', 'text'], ['degree', 'Degree', 'text'],
            ['semester', 'Current semester', 'number'], ['cgpa', 'CGPA', 'number'], ['careerInterest', 'Career interest', 'text'], ['targetRole', 'Target role', 'text'],
          ].map(([name, label, type]) => <label key={name}>{label}<input name={name} type={type} value={form[name]} onChange={update} min={type === 'number' ? 0 : undefined} required /></label>)}
        </div>
        <div className="form-actions"><Button type="submit" disabled={loading}>{loading ? 'Saving...' : 'Save profile'}</Button><Button type="button" variant="secondary" onClick={() => navigate('/dashboard')}>Cancel</Button></div>
        {status && <p className="status" role="status">{status}</p>}
      </form>
    </Card>
  </>
}

function Profile() {
  const [form, setForm] = useState({ name: '', college: '', degree: '', semester: '', cgpa: '', careerInterest: '', targetRole: '' })
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState('')
  const api = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'
  const token = () => localStorage.getItem('studentpulse_token')

  useEffect(() => {
    const currentToken = token()
    if (!currentToken) { setLoading(false); return }
    fetch(`${api}/profile`, { headers: { Authorization: `Bearer ${currentToken}` } })
      .then((response) => response.json())
      .then((result) => {
        if (result.success) {
          const profile = result.data.profile || {}
          setForm({
            name: result.data.user?.name || '',
            college: profile.college || '',
            degree: profile.degree || '',
            semester: profile.semester || '',
            cgpa: profile.cgpa || '',
            careerInterest: profile.careerInterest || '',
            targetRole: profile.targetRole || '',
          })
        }
      })
      .finally(() => setLoading(false))
  }, [api])

  if (loading) return <><PageHeader title="Profile" subtitle="Loading your saved profile." /><Card><p>Loading...</p></Card></>
  return <>
    <PageHeader title="Profile" subtitle="Manage your academic, career, and learning preferences." />
    <Card className="form-card">
      <form onSubmit={async (event) => {
        event.preventDefault()
        setStatus('')
        try {
          const response = await fetch(`${api}/profile`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
            body: JSON.stringify({
              ...form,
              semester: form.semester ? Number(form.semester) : undefined,
              cgpa: form.cgpa ? Number(form.cgpa) : undefined,
            }),
          })
          const result = await response.json()
          if (!response.ok) throw new Error(result.error?.message || 'Unable to save profile')
          setStatus('Profile updated successfully.')
        } catch (error) { setStatus(error.message) }
      }}>
        <div className="form-grid">
          {[
            ['name', 'Full name'], ['college', 'College'], ['degree', 'Degree'],
            ['semester', 'Current semester'], ['cgpa', 'CGPA'],
            ['careerInterest', 'Career interest'], ['targetRole', 'Target role'],
          ].map(([name, label]) => <label key={name}>{label}<input name={name} type={name === 'semester' || name === 'cgpa' ? 'number' : 'text'} value={form[name]} onChange={(event) => setForm({ ...form, [name]: event.target.value })} /></label>)}
        </div>
        <div className="form-actions"><Button type="submit">Save changes</Button></div>
        {status && <p className={status.includes('successfully') ? 'status' : 'error-text'} role="status">{status}</p>}
      </form>
    </Card>
  </>
}

function AcademicsPage() {
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState({ semester: '', subject: '', name: '', obtained: '', maximum: '' })
  const [status, setStatus] = useState('')
  const [uploadOpen, setUploadOpen] = useState(false)
  const [academicAnalytics, setAcademicAnalytics] = useState(null)
  const api = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'
  const headers = () => ({ Authorization: `Bearer ${localStorage.getItem('studentpulse_token')}` })
  const load = async () => {
    try {
      const academicResponse = await fetch(`${api}/academics`, { headers: headers() })
      const academicResult = await academicResponse.json()
      if (!academicResponse.ok || !academicResult.success) throw new Error(academicResult.error?.message || 'Unable to load academic records.')
      setRecords(academicResult.data)
      try {
        const dashboardResponse = await fetch(`${api}/dashboard`, { headers: headers() })
        const dashboardResult = await dashboardResponse.json()
        if (!dashboardResponse.ok || !dashboardResult.success || !dashboardResult.data.academic) {
          throw new Error(dashboardResult.error?.message || 'Academic analytics are temporarily unavailable.')
        }
        setAcademicAnalytics(dashboardResult.data.academic)
      } catch (analyticsError) {
        setAcademicAnalytics(null)
        setStatus(analyticsError.message)
      }
    } catch (error) {
      setStatus(error.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [])

  const subjectPerformance = records.map((record) => {
    const assessments = record.assessments || []
    const scores = assessments
      .filter((assessment) => assessment.maximum > 0)
      .map((assessment) => (assessment.obtained / assessment.maximum) * 100)
    return {
      name: record.subject,
      value: scores.length ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : null,
    }
  }).filter((item) => item.value !== null).sort((left, right) => left.value - right.value)

  const submit = async (event) => {
    event.preventDefault()
    setStatus('')
    try {
      const maximum = Number(form.maximum)
      const obtained = Number(form.obtained)
      if (maximum <= 0 || obtained < 0 || obtained > maximum) throw new Error('Obtained marks must be between zero and maximum marks.')
      const response = await fetch(`${api}/academics`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers() },
        body: JSON.stringify({
          semester: Number(form.semester),
          subject: form.subject,
          assessments: [{ name: form.name, obtained, maximum }],
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error?.message || 'Unable to add academic record')
      setForm({ semester: '', subject: '', name: '', obtained: '', maximum: '' })
      setStatus('Academic record added.')
      setFormOpen(false)
      await load()
    } catch (error) { setStatus(error.message) }
  }

  return <>
    <PageHeader title="Academic Performance" subtitle="Track subjects, assessments, trends, and weak areas." action={<Button onClick={() => setFormOpen((open) => !open)}>{formOpen ? 'Close form' : 'Add academic'}</Button>} />
    {formOpen && <Card className="form-card">
      <form onSubmit={submit}>
        <div className="form-grid">
          <label>Semester<input type="number" min="1" max="12" value={form.semester} onChange={(event) => setForm({ ...form, semester: event.target.value })} required /></label>
          <label>Subject<input value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} required /></label>
          <label>Assessment<input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required /></label>
          <label>Obtained marks<input type="number" min="0" step="any" value={form.obtained} onChange={(event) => setForm({ ...form, obtained: event.target.value })} required /></label>
          <label>Maximum marks<input type="number" min="0.01" step="any" value={form.maximum} onChange={(event) => setForm({ ...form, maximum: event.target.value })} required /></label>
        </div>
        <div className="form-actions">
          <Button type="submit">Add assessment</Button>
          <Button type="button" variant="secondary" onClick={() => setUploadOpen(true)}>Upload result</Button>
          <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
        </div>
      </form>
    </Card>}
    {status && <p className={status.includes('added') || status.includes('successfully') ? 'status' : 'error-text'} role="status">{status}</p>}
    {uploadOpen && <ResultUpload
      onClose={() => setUploadOpen(false)}
      onImported={async () => {
        setUploadOpen(false)
        setFormOpen(false)
        setStatus('Results imported successfully.')
        await load()
      }}
    />}
    {!loading && records.length > 0 && <>
      <AcademicInsightCard records={records} />
      {academicAnalytics && <Card className="semester-card">
        <div className="semester-card-heading">
          <div><h2>Semester performance</h2><p>Calculated from your saved assessment records.</p></div>
          {academicAnalytics.assessmentCount >= 2 && <div className={`semester-trend ${academicAnalytics.trend >= 0 ? 'trend-up' : 'trend-down'}`}><span>Assessment trend</span><b>{academicAnalytics.trend > 0 ? '+' : ''}{academicAnalytics.trend}%</b></div>}
        </div>
        {academicAnalytics.semesterAverages?.length
          ? <div className="semester-average-list">{academicAnalytics.semesterAverages.map((item) => <div key={item.semester}><span>Semester {item.semester}</span><b>{item.percentage}%</b><div className="progress"><span style={{ width: `${item.percentage}%` }} /></div></div>)}</div>
          : <p className="muted">Add a semester assessment to see semester averages.</p>}
      </Card>}
      <div style={{ marginTop: 12 }}>
        <PerformanceChart title="Subject performance" type="bar" data={subjectPerformance} />
      </div>
    </>}
    <div className="data-list">
      {loading ? <Card>Loading...</Card> : records.length ? records.map((record) => <Card key={record._id}><h3>{record.subject}</h3><p className="body-text">Semester {record.semester}</p>{record.assessments.map((assessment) => <p key={assessment._id}>{assessment.name}: <b>{assessment.obtained}/{assessment.maximum}</b></p>)}</Card>) : <Card><EmptyState title="No academic records" description="Add the first subject assessment to begin tracking performance." /></Card>}
    </div>
  </>
}

function SkillsPage() {
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState({ name: '', category: 'Programming', proficiency: '', experienceMonths: '' })
  const [resumeFile, setResumeFile] = useState(null)
  const [status, setStatus] = useState('')
  const resumeInputRef = useRef(null)
  const api = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'
  const headers = () => ({ Authorization: `Bearer ${localStorage.getItem('studentpulse_token')}` })
  const load = () => fetch(`${api}/skills`, { headers: headers() }).then((response) => response.json()).then((result) => {
    if (result.success) setRecords(result.data)
  }).finally(() => setLoading(false))
  useEffect(() => { load() }, [])

  const submit = async (event) => {
    event.preventDefault()
    setStatus('')
    try {
      const response = await fetch(`${api}/skills`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers() },
        body: JSON.stringify({ ...form, proficiency: Number(form.proficiency), experienceMonths: Number(form.experienceMonths || 0) }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error?.message || 'Unable to add skill')
      setForm({ name: '', category: 'Programming', proficiency: '', experienceMonths: '' })
      setStatus('Skill added.')
      setFormOpen(false)
      await load()
    } catch (error) { setStatus(error.message) }
  }

  const selectResume = (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    const extension = file.name.split('.').pop()?.toLowerCase()
    if (!['pdf', 'doc', 'docx'].includes(extension)) {
      setResumeFile(null)
      setStatus('Choose a PDF, DOC, or DOCX resume.')
      event.target.value = ''
      return
    }
    setResumeFile(file)
    setStatus('')
  }

  const removeResume = () => {
    setResumeFile(null)
    setStatus('')
    if (resumeInputRef.current) resumeInputRef.current.value = ''
  }

  return <>
    <PageHeader title="Technical Skills" subtitle="Add evidence-backed proficiency records." action={<Button onClick={() => setFormOpen((open) => !open)}>{formOpen ? 'Close form' : 'Add technical skill'}</Button>} />
    {formOpen && <Card className="form-card"><form onSubmit={submit}>
      <div className="form-grid">
        <label>Skill name<input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required /></label>
        <label>Category<select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>{['Programming','Frontend','Backend','Database','DSA','Cloud','Machine Learning','Generative AI','Cybersecurity','Software Engineering'].map((category) => <option key={category}>{category}</option>)}</select></label>
        <label>Proficiency (0-100)<input type="number" min="0" max="100" value={form.proficiency} onChange={(event) => setForm({ ...form, proficiency: event.target.value })} required /></label>
        <label>Experience (months)<input type="number" min="0" value={form.experienceMonths} onChange={(event) => setForm({ ...form, experienceMonths: event.target.value })} /></label>
      </div>
      <div className="form-actions">
        <Button type="submit">Add skill</Button>
        <Button type="button" variant="secondary" onClick={() => resumeInputRef.current?.click()}>Upload resume</Button>
        <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
        <input
          ref={resumeInputRef}
          className="visually-hidden-input"
          type="file"
          accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          aria-label="Choose resume file"
          onChange={selectResume}
        />
      </div>
      {resumeFile && <div className="resume-file-preview">
        <span><strong>{resumeFile.name}</strong> · {(resumeFile.size / 1024).toFixed(1)} KB</span>
        <Button type="button" variant="secondary" onClick={removeResume}>Remove resume</Button>
        <p className="body-text">Selected in this page only; no file is uploaded to the server.</p>
      </div>}
    </form></Card>}
    {status && <p className={status.includes('added') ? 'status' : 'error-text'} role="status">{status}</p>}
    {loading ? <LoadingSkeleton rows={4} /> : records.length ? <>
      <div style={{ marginTop: 12 }}>
        <PerformanceChart title="Skill proficiency" type="bar" data={records.map((skill) => ({ name: skill.name, value: skill.proficiency }))} />
      </div>
      <div className="data-list">{records.map((skill) => <SkillAnalysisCard key={skill._id} skill={skill} />)}</div>
    </> : <Card><AIEmptyState title="No skills yet" description="Add a skill with your realistic proficiency score." /></Card>}
  </>
}

function ProjectsPage() {
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({ title: '', description: '', githubUrl: '', liveUrl: '', technologies: '', status: 'completed' })
  const [status, setStatus] = useState('')
  const api = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'
  const headers = () => ({ Authorization: `Bearer ${localStorage.getItem('studentpulse_token')}` })
  const load = () => fetch(`${api}/projects`, { headers: headers() }).then((response) => response.json()).then((result) => {
    if (result.success) setRecords(result.data)
  }).finally(() => setLoading(false))
  useEffect(() => { load() }, [])

  const submit = async (event) => {
    event.preventDefault()
    setSaving(true)
    setStatus('')
    try {
      const response = await fetch(`${api}/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers() },
        body: JSON.stringify({ ...form, technologies: form.technologies.split(',').map((item) => item.trim()).filter(Boolean), skillsDemonstrated: [] }),
      })
      const result = await response.json()
      if (!response.ok || !result.success) throw new Error(result.error?.message || 'Unable to add project')
      setForm({ title: '', description: '', githubUrl: '', liveUrl: '', technologies: '', status: 'completed' })
      setFormOpen(false)
      setStatus('Project added and evaluated.')
      await load()
    } catch (error) { setStatus(error.message) } finally { setSaving(false) }
  }

  const evaluations = records.map((project) => ({ project, ...evaluateProject(project) }))
  const average = evaluations.length
    ? Math.round(evaluations.reduce((sum, item) => sum + item.score, 0) / evaluations.length)
    : null

  return <>
    <PageHeader title="Project Portfolio" subtitle="Record projects, demonstrate practical experience, and review readiness." action={<Button onClick={() => { setFormOpen((open) => !open); setStatus('') }}>{formOpen ? 'Close form' : 'Add project'}</Button>} />
    {formOpen && <Card className="form-card evaluation-form-card"><form onSubmit={submit}>
      <div className="evaluation-form-heading"><div><p className="eyebrow">PROJECT DETAILS</p><h2>Add project for evaluation</h2><p className="body-text">Your project will appear in the portfolio and its readiness evaluation will be calculated immediately.</p></div></div>
      <div className="form-grid">
        <label>Title<input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required /></label>
        <label>Status<select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}><option value="planned">Planned</option><option value="in-progress">In progress</option><option value="completed">Completed</option></select></label>
        <label>GitHub URL<input type="url" value={form.githubUrl} onChange={(event) => setForm({ ...form, githubUrl: event.target.value })} /></label>
        <label>Live URL<input type="url" value={form.liveUrl} onChange={(event) => setForm({ ...form, liveUrl: event.target.value })} /></label>
        <label>Technologies (comma-separated)<input value={form.technologies} onChange={(event) => setForm({ ...form, technologies: event.target.value })} /></label>
        <label>Description<textarea rows="4" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} required /></label>
      </div>
      <div className="form-actions"><Button type="submit" disabled={saving}>{saving ? 'Saving project...' : 'Add and evaluate project'}</Button><Button type="button" variant="secondary" onClick={() => setFormOpen(false)} disabled={saving}>Cancel</Button></div>
    </form></Card>}
    {status && <p className={status.includes('added') ? 'status' : 'error-text'} role="status">{status}</p>}
    <div className="data-list project-list">{loading ? <Card>Loading...</Card> : records.length ? records.map((project) => {
      const status = project.status || 'planned'
      const statusClass = status.toLowerCase().replace(/[^a-z0-9-]/g, '')
      const statusLabel = status.replace(/-/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
      const githubUrl = getSafeExternalUrl(project.githubUrl)
      const liveUrl = getSafeExternalUrl(project.liveUrl)
      return <Card className="project-card" key={project._id}>
        <div className="project-card-heading">
          <span className="project-card-icon"><BriefcaseBusiness size={17} /></span>
          <div className="project-card-title">
            <p className={`project-card-status project-status-${statusClass}`}>{statusLabel}</p>
            <h3>{project.title}</h3>
          </div>
        </div>
        {project.description && <p className="project-card-description">{project.description}</p>}
        <div className="project-card-footer">
          {project.technologies?.length
            ? <ul className="project-tech-list" aria-label="Technologies">
                {project.technologies.map((technology, index) => <li key={`${technology}-${index}`}>{technology}</li>)}
              </ul>
            : <span className="project-card-muted">No technologies listed</span>}
          {(githubUrl || liveUrl) && <div className="project-card-links">
            {githubUrl && <a href={githubUrl} target="_blank" rel="noopener noreferrer"><Github size={15} /> Source code <ExternalLink size={13} /></a>}
            {liveUrl && <a href={liveUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /> Live demo</a>}
          </div>}
        </div>
      </Card>
    }) : <Card><EmptyState title="No projects yet" description="Add a project with description, technologies, or code evidence." /></Card>}</div>
    {evaluations.length > 0 && <>
      <section className="project-evaluation-section">
        <p className="eyebrow">PROJECT EVALUATION</p>
        <h2>Readiness overview</h2>
        <div className="metric-grid evaluation-summary">
          <Card className="metric"><p>Average readiness</p><strong>{average}%</strong><div className="progress"><span style={{ width: `${average}%` }} /></div></Card>
          <Card className="metric"><p>Projects evaluated</p><strong>{evaluations.length}</strong><p className="body-text">Recorded projects</p></Card>
          <Card className="metric"><p>With code links</p><strong>{evaluations.filter((item) => item.project.githubUrl).length}</strong><p className="body-text">Repository evidence</p></Card>
          <Card className="metric"><p>Deployed</p><strong>{evaluations.filter((item) => item.project.liveUrl).length}</strong><p className="body-text">Live demonstrations</p></Card>
        </div>
        <div className="evaluation-grid">
          {evaluations.map(({ project, score, factors, strengths, improvements }) => (
            <ProjectAnalysisCard key={project._id} project={project} evaluation={{ score, factors, strengths, improvements }} />
          ))}
        </div>
      </section>
    </>}
  </>
}

function evaluateProject(project) {
  const technologyCount = project.technologies?.length || 0
  const descriptionLength = project.description?.trim().length || 0
  const factors = {
    'Code availability': project.githubUrl ? 20 : 0,
    'Deployment': project.liveUrl ? 20 : 0,
    'Technology usage': Math.min(20, technologyCount * 5),
    'Practical application': project.status === 'completed' ? 15 : project.status === 'in-progress' ? 8 : 3,
    'Documentation': descriptionLength >= 80 ? 15 : descriptionLength >= 40 ? 10 : descriptionLength >= 10 ? 5 : 0,
    'Skill evidence': Math.min(10, (project.skillsDemonstrated?.length || 0) * 5),
  }
  const score = Object.values(factors).reduce((sum, value) => sum + value, 0)
  const strengths = Object.entries(factors).filter(([, value]) => value >= 10).map(([name]) => name)
  const improvements = Object.entries(factors).filter(([, value]) => value < 10).map(([name]) => name)
  return { score, factors, strengths, improvements }
}

function LearningRoadmapPage() {
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [roadmap, setRoadmap] = useState(null)
  const [targetRole, setTargetRole] = useState('')
  const [skillRows, setSkillRows] = useState([])
  const [error, setError] = useState('')
  const api = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'

  useEffect(() => {
    const token = localStorage.getItem('studentpulse_token')
    if (!token) { setLoading(false); return }
    const headers = { Authorization: `Bearer ${token}` }
    Promise.all([
      fetch(`${api}/roadmap`, { headers }).then((response) => response.json()),
      fetch(`${api}/profile`, { headers }).then((response) => response.json()),
      fetch(`${api}/skills`, { headers }).then((response) => response.json()),
    ])
      .then(([roadmapResult, profileResult, skillResult]) => {
        if (roadmapResult.success) setRoadmap(roadmapResult.data)
        if (profileResult.success) {
          const role = profileResult.data.profile?.targetRole || ''
          setTargetRole(role)
        }
        if (skillResult.success) {
          const savedSkills = skillResult.data
          const role = profileResult.success ? profileResult.data.profile?.targetRole || '' : ''
          const requirements = resolveRoleRequirements(role)
          setSkillRows(Object.entries(requirements).map(([name, required]) => {
            const saved = savedSkills.find((skill) => skill.name.toLowerCase() === name.toLowerCase())
            return { name, current: saved?.proficiency || 0, required }
          }))
        }
      })
      .finally(() => setLoading(false))
  }, [api])

  const generate = async () => {
    setGenerating(true)
    setError('')
    try {
      const token = localStorage.getItem('studentpulse_token')
      const response = await fetch(`${api}/roadmap/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: '{}',
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error?.message || 'Unable to generate roadmap')
      setRoadmap(result.data.roadmap)
    } catch (caught) { setError(caught.message) }
    finally { setGenerating(false) }
  }

  if (loading) return <><PageHeader title="Learning Roadmap" subtitle="Loading saved milestones." /><Card>Loading...</Card></>
  return <>
    <PageHeader title="Learning Roadmap" subtitle="Generate milestones from your real academic and skill data." action={<Button onClick={generate} disabled={generating}>{generating ? 'Generating...' : roadmap ? 'Regenerate with AI' : 'Generate with AI'}</Button>} />
    {error && <Card className="ai-notice"><p>{error}</p></Card>}
    {!roadmap?.milestones?.length ? <Card><EmptyState title="No learning roadmap yet" description="Generate a roadmap using your profile, academics, skills, and projects." action={<Button onClick={generate} disabled={generating}>{generating ? 'Generating...' : 'Generate roadmap'}</Button>} /></Card> :
      <div className="roadmap-board">
        {roadmap.milestones.map((milestone, index) => <Card className="roadmap-milestone" key={milestone._id || index}>
          <div className="roadmap-step">
            <span>{index + 1}</span>
            <div className="roadmap-step-copy"><p className="eyebrow">{milestone.priority.toUpperCase()} PRIORITY · {milestone.durationWeeks} WEEK{milestone.durationWeeks === 1 ? '' : 'S'}</p><h2>{milestone.title}</h2></div>
            <span className={`roadmap-milestone-status ${milestone.completed ? 'is-complete' : ''}`}>{milestone.completed ? 'Completed' : 'To do'}</span>
          </div>
          <p className="body-text">{milestone.description}</p>
          <div className="progress"><span style={{ width: milestone.completed ? '100%' : '0%' }} /></div>
        </Card>)}
      </div>}
  </>
}

function CareerGuidancePage() {
  const [loading, setLoading] = useState(false)
  const [guidance, setGuidance] = useState(null)
  const [error, setError] = useState('')
  const api = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'

  const generate = async () => {
    setLoading(true)
    setError('')
    try {
      const token = localStorage.getItem('studentpulse_token')
      const response = await fetch(`${api}/career/guidance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: '{}',
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error?.message || 'Unable to generate career guidance')
      setGuidance(result.data)
    } catch (caught) {
      setError(caught.message)
    } finally {
      setLoading(false)
    }
  }

  return <>
    <PageHeader title="Career Guidance" subtitle="Explore role suitability and a personalized learning direction." action={<Button onClick={generate} disabled={loading}>{loading ? 'Generating...' : 'Generate guidance'}</Button>} />
    {error && <Card><p className="error-text">{error}</p></Card>}
    {loading ? <LoadingSkeleton rows={3} /> : !guidance ? <Card><AIEmptyState title="Generate career guidance" description="Use your saved profile, skills, and projects to receive an evidence-based recommendation." action={<Button onClick={generate} disabled={loading}>{loading ? 'Generating...' : 'Generate with Google AI'}</Button>} /></Card> :
      <AIResponseRenderer data={guidance} type="career" />}
  </>
}

const roleRequirements = {
  'Full-Stack Developer': { React: 80, 'Node.js': 80, JavaScript: 85, MongoDB: 70, 'REST APIs': 75, Git: 70, DSA: 60 },
  'Python Developer': { Python: 90, 'REST APIs': 75, SQL: 75, DSA: 65, Git: 70, Flask: 80, Pandas: 65 },
  'Data Analyst': { SQL: 85, Python: 75, Pandas: 70, 'Data Visualization': 70, Excel: 65, Statistics: 75, Communication: 70 },
  'AI Engineer': { Python: 90, 'Machine Learning': 85, 'Generative AI': 80, Pandas: 70, SQL: 60, DSA: 70, Communication: 60 },
  'Frontend Developer': { JavaScript: 85, React: 80, HTML: 75, CSS: 75, 'REST APIs': 60, Git: 70, 'Frontend Testing': 65 },
  'Backend Developer': { 'Node.js': 85, 'REST APIs': 85, SQL: 75, MongoDB: 70, Git: 75, DSA: 70, 'System Design': 60 },
  'Software Engineer': { DSA: 80, Git: 75, 'REST APIs': 70, JavaScript: 65, Python: 65, 'Software Engineering': 80, 'System Design': 65 },
  'MERN Stack Developer': { React: 80, 'Node.js': 80, JavaScript: 85, MongoDB: 75, Express: 75, 'REST APIs': 75, Git: 70 },
  'Machine Learning Engineer': { Python: 90, 'Machine Learning': 90, Pandas: 75, SQL: 65, DSA: 65, Git: 70, 'Model Deployment': 70 },
}

function resolveRoleRequirements(role) {
  if (!role) return {}
  const normalized = role.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  if (normalized.includes('mern')) return roleRequirements['MERN Stack Developer']
  if (normalized.includes('full stack') || normalized.includes('fullstack')) return roleRequirements['Full-Stack Developer']
  if (normalized.includes('frontend') || normalized.includes('front end')) return roleRequirements['Frontend Developer']
  if (normalized.includes('backend') || normalized.includes('back end')) return roleRequirements['Backend Developer']
  if (normalized.includes('data analyst') || normalized.includes('data analytics')) return roleRequirements['Data Analyst']
  if (normalized.includes('ai') || normalized.includes('machine learning')) {
    return normalized.includes('engineer') ? roleRequirements['Machine Learning Engineer'] : roleRequirements['AI Engineer']
  }
  if (normalized.includes('python')) return roleRequirements['Python Developer']
  if (normalized.includes('software')) return roleRequirements['Software Engineer']
  const exact = Object.keys(roleRequirements).find((name) => name.toLowerCase() === normalized)
  return exact ? roleRequirements[exact] : roleRequirements['Software Engineer']
}

function SkillGapsPage() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [targetRole, setTargetRole] = useState('')
  const [skills, setSkills] = useState([])
  const [profile, setProfile] = useState(null)
  const api = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'

  useEffect(() => {
    const token = localStorage.getItem('studentpulse_token')
    if (!token) { setLoading(false); return }
    const headers = { Authorization: `Bearer ${token}` }
    Promise.all([
      fetch(`${api}/profile`, { headers }).then((response) => response.json()),
      fetch(`${api}/skills`, { headers }).then((response) => response.json()),
    ]).then(([profileResult, skillResult]) => {
      if (profileResult.success) {
        setProfile(profileResult.data.profile)
        setTargetRole(profileResult.data.profile?.targetRole || '')
      }
      if (skillResult.success) setSkills(skillResult.data)
    }).finally(() => setLoading(false))
  }, [api])

  const requirements = resolveRoleRequirements(targetRole)
  const rows = Object.entries(requirements).map(([name, required]) => {
    const saved = skills.find((skill) => skill.name.toLowerCase() === name.toLowerCase())
    const current = saved?.proficiency || 0
    const gap = Math.max(0, required - current)
    const evidence = saved?.projectEvidence?.length || 0
    return {
      name,
      required,
      current,
      gap,
      evidence,
      status: gap === 0 ? 'Strong' : gap >= 30 ? 'Missing' : 'Weak',
    }
  }).sort((a, b) => b.gap - a.gap)

  if (loading) return <><PageHeader title="Skill Gap Analysis" subtitle="Loading role requirements and evidence." /><Card>Loading...</Card></>
  return <>
    <PageHeader title="Skill Gap Analysis" subtitle={targetRole ? `Evidence compared with ${targetRole} requirements.` : 'Set a target role in your profile to generate role requirements.'} action={<Button variant="secondary" onClick={() => navigate('/skills')}>Manage skills</Button>} />
    {!targetRole ? <Card><EmptyState title="No target role selected" description="Complete your profile and select a career target." action={<Button onClick={() => navigate('/profile')}>Edit profile</Button>} /></Card> :
      !rows.length ? <Card><EmptyState title="No role requirements configured" description={`No benchmark set exists for ${targetRole} yet.`} /></Card> :
      <>
        <div className="gap-charts">
          <Card className="chart-card">
            <h2>Current vs required</h2>
            <div className="chart-frame">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rows} layout="vertical" margin={{ top: 8, right: 28, left: 4, bottom: 8 }}>
                  <CartesianGrid stroke="#ece9f3" strokeDasharray="3 3" horizontal={false} />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                    tickFormatter={(value) => `${value}%`}
                    tick={{ fill: '#7b8293', fontSize: 11 }}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={132}
                    tick={{ fill: '#697187', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip formatter={(value, name) => [`${value}%`, name]} />
                  <Legend verticalAlign="bottom" height={28} />
                  <Bar dataKey="current" name="Current" fill="#7957f5" maxBarSize={16} radius={[0, 4, 4, 0]} />
                  <Bar dataKey="required" name="Required" fill="#c9c1e8" maxBarSize={16} radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card className="chart-card">
            <h2>Skill readiness profile</h2>
            <div className="chart-frame">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={rows}>
                  <PolarGrid stroke="#ddd8ea" />
                  <PolarAngleAxis dataKey="name" tick={{ fill: '#697187', fontSize: 10 }} />
                  <Radar name="Current" dataKey="current" stroke="#7957f5" fill="#7957f5" fillOpacity={0.22} />
                  <Radar name="Required" dataKey="required" stroke="#aaa1c8" fill="#aaa1c8" fillOpacity={0.08} />
                  <Tooltip />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
        <div className="gap-grid">
          {rows.map((row) => <SkillGapCard
            key={row.name}
            name={row.name}
            current={row.current}
            required={row.required}
            status={row.status}
            evidence={row.evidence}
            recommendation={row.gap > 0 ? `Build evidence through practice and a measurable ${targetRole} exercise.` : 'Maintain this skill through continued project application.'}
          />)}
        </div>
      </>}
  </>
}

function ActionPlansPage() {
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [source, setSource] = useState('')
  const [evidenceSummary, setEvidenceSummary] = useState(null)
  const [status, setStatus] = useState('')
  const api = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'
  const headers = () => ({ Authorization: `Bearer ${localStorage.getItem('studentpulse_token')}` })

  const load = () => fetch(`${api}/action-plans`, { headers: headers() })
    .then((response) => response.json())
    .then((result) => { if (result.success) setTasks(result.data) })
    .finally(() => setLoading(false))

  useEffect(() => { load() }, [])

  const generate = async () => {
    setGenerating(true)
    setStatus('')
    try {
      const response = await fetch(`${api}/action-plans/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers() },
        body: '{}',
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error?.message || 'Unable to generate action plans')
      setTasks(result.data.tasks)
      setSource(result.data.source)
      setEvidenceSummary(result.data.evidenceSummary)
      setStatus(result.data.source === 'roadmap'
        ? 'Action plan built from your saved roadmap milestones.'
        : result.data.source === 'gemini'
          ? 'Action plan generated from your full evidence by Google AI.'
          : 'Action plan generated from your complete saved evidence.')
    } catch (error) { setStatus(error.message) }
    finally { setGenerating(false) }
  }

  const updateStatus = async (task, statusValue) => {
    await fetch(`${api}/action-plans/${task._id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...headers() },
      body: JSON.stringify({ status: statusValue }),
    })
    await load()
  }

  const remove = async (task) => {
    await fetch(`${api}/action-plans/${task._id}`, { method: 'DELETE', headers: headers() })
    await load()
  }

  const groups = [
    ['High', 'High priority'],
    ['Medium', 'Medium priority'],
    ['Low', 'Low priority'],
  ]
  const roadmapTasks = tasks
    .filter((task) => task.roadmapMilestoneId)
    .sort((left, right) => left.roadmapOrder - right.roadmapOrder)
  const completedRoadmapTasks = roadmapTasks.filter((task) => task.status === 'done').length

  if (loading) return <><PageHeader title="My Action Plans" subtitle="Loading saved actions." /><Card>Loading...</Card></>
  return <>
    <PageHeader title="My Action Plans" subtitle="Complete and track daily, high-impact actions." action={<Button onClick={generate} disabled={generating}>{generating ? 'Analyzing evidence...' : 'Build plan from all data'}</Button>} />
    {status && <p className={status.includes('failed') || status.includes('Unable') ? 'error-text' : 'status'} role="status">{status}</p>}
    {evidenceSummary && <Card className="evidence-summary"><p className="eyebrow">{source === 'roadmap' ? 'ROADMAP TO-DO LIST' : source === 'gemini' ? 'GOOGLE AI ACTION PLAN' : 'STUDENTPULSE EVIDENCE PLAN'}</p><div className="evidence-grid"><span>Target: <b>{evidenceSummary.targetRole}</b></span><span>Academic: <b>{evidenceSummary.academicAverage ?? '—'}%</b></span><span>Skills: <b>{evidenceSummary.skills.length}</b></span><span>Projects: <b>{evidenceSummary.projects.length}</b></span><span>Interview avg: <b>{evidenceSummary.interviewAverage ?? '—'}</b></span></div></Card>}
    {!tasks.length ? <Card><EmptyState title="No action plans yet" description="Add one task to start tracking progress." /></Card> :
      roadmapTasks.length ? <section className="action-group roadmap-action-group">
        <div className="roadmap-todo-heading"><h2>Roadmap to-do list</h2><span>{completedRoadmapTasks} of {roadmapTasks.length} complete</span></div>
        <div className="progress roadmap-todo-progress"><span style={{ width: `${completedRoadmapTasks / roadmapTasks.length * 100}%` }} /></div>
        <div className="action-grid">{roadmapTasks.map((task) => <ActionPlanCard key={task._id} task={task} onStatusChange={updateStatus} onDelete={remove} />)}</div>
      </section> : groups.map(([priority, label]) => {
        const groupTasks = tasks.filter((task) => task.priority === priority)
        return groupTasks.length ? <section className="action-group" key={priority}><h2>{label}</h2><div className="action-grid">{groupTasks.map((task) => <ActionPlanCard key={task._id} task={task} onStatusChange={updateStatus} onDelete={remove} />)}</div></section> : null
      })}
  </>
}

function InterviewPage() {
  const questions = {
    HR: ['Tell me about yourself.', 'Why should we hire you?', 'Describe a conflict and how you resolved it.'],
    Technical: ['Explain REST and when you would use it.', 'How would you debug a slow application?', 'What is the difference between SQL and NoSQL?'],
    Python: ['Explain Python decorators.', 'How does garbage collection work in Python?', 'How would you handle exceptions in a service?'],
    Java: ['Explain OOP principles.', 'How does the Java memory model work?', 'Difference between HashMap and Hashtable?'],
    JavaScript: ['Explain closures.', 'What is the event loop?', 'Difference between map and forEach?'],
    React: ['How does React reconciliation work?', 'When would you use useEffect?', 'Explain lifting state up.'],
    'Node.js': ['How does Node.js handle I/O?', 'Explain Express middleware.', 'How would you protect a REST API?'],
    DBMS: ['Explain normalization.', 'What is an index?', 'Difference between a transaction and a join?'],
    OS: ['Explain process vs thread.', 'What is a deadlock?', 'How does virtual memory work?'],
    CN: ['Explain TCP vs UDP.', 'What happens during DNS resolution?', 'How does HTTPS work?'],
    DSA: ['Explain binary search complexity.', 'How would you detect a cycle in a linked list?', 'When should you use a hash table?'],
    ML: ['Explain overfitting.', 'Difference between precision and recall?', 'How does a train-test split work?'],
    GenAI: ['Explain retrieval-augmented generation.', 'What are prompt hallucinations?', 'How should you evaluate an LLM application?'],
  }
  const [category, setCategory] = useState('HR')
  const [questionIndex, setQuestionIndex] = useState(0)
  const [answer, setAnswer] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState(null)
  const [history, setHistory] = useState([])
  const [error, setError] = useState('')
  const api = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'

  useEffect(() => {
    const token = localStorage.getItem('studentpulse_token')
    if (!token) return
    fetch(`${api}/interviews`, { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => response.json())
      .then((payload) => { if (payload.success) setHistory(payload.data) })
  }, [api])

  const selectCategory = (name) => {
    setCategory(name)
    setQuestionIndex(0)
    setAnswer('')
    setResult(null)
  }

  const submit = async () => {
    setSubmitting(true)
    setError('')
    try {
      const response = await fetch(`${api}/interviews/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('studentpulse_token')}` },
        body: JSON.stringify({ category, question: questions[category][questionIndex], answer }),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error?.message || 'Unable to evaluate answer')
      setResult(payload.data)
      setHistory((current) => [payload.data, ...current].slice(0, 20))
    } catch (caught) { setError(caught.message) }
    finally { setSubmitting(false) }
  }

  return <>
    <PageHeader title="Interview Preparation" subtitle="Practice structured answers across technical and behavioral categories." />
    {history.length > 0 && <div style={{ marginBottom: 12 }}>
      <PerformanceChart
        title="Interview performance over time"
        data={[...history].reverse().map((item, index) => ({ name: `S${index + 1}`, value: item.score * 10 }))}
        series={[{ key: 'value', name: 'Score', color: '#7957f5' }]}
      />
    </div>}
    <div className="interview-layout">
      <Card className="interview-main">
        <div className="category-tabs" role="tablist" aria-label="Interview categories">
          {Object.keys(questions).map((name) => <button type="button" role="tab" aria-selected={category === name} key={name} className={category === name ? 'active' : ''} onClick={() => selectCategory(name)}>{name}</button>)}
        </div>
        <div className="question-panel">
          <p className="eyebrow">{category.toUpperCase()} QUESTION {questionIndex + 1} OF {questions[category].length}</p>
          <h2>{questions[category][questionIndex]}</h2>
          <label>Written answer<textarea rows="8" value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="Structure your answer with a clear explanation, example, and result..." /></label>
          <div className="form-actions">
            <Button onClick={submit} disabled={submitting || answer.trim().split(/\s+/).length < 5}>{submitting ? 'Evaluating...' : 'Submit for evaluation'}</Button>
            <Button variant="secondary" onClick={() => { setQuestionIndex((questionIndex + 1) % questions[category].length); setAnswer(''); setResult(null) }}>Next question</Button>
          </div>
          {error && <p className="error-text">{error}</p>}
          {submitting && <LoadingSkeleton rows={2} />}
          {result && <InterviewFeedbackCard result={{ ...result, weaknesses: result.weaknesses || result.missingConcepts || [] }} />}
        </div>
      </Card>
      <Card className="interview-history"><h2>Practice history</h2>{history.length ? history.map((item) => <div className="history-row" key={item._id}><div><b>{item.category}</b><p>{item.question}</p></div><strong>{item.score}/10</strong></div>) : <EmptyState title="No sessions yet" description="Submit an answer to start your interview history." />}</Card>
    </div>
  </>
}

function ReadinessPage() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [breakdown, setBreakdown] = useState([])
  const [overall, setOverall] = useState(null)
  useEffect(() => {
    const token = localStorage.getItem('studentpulse_token')
    if (!token) { setLoading(false); setError('Sign in to view readiness from saved records.'); return }
    const api = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'
    const headers = { Authorization: `Bearer ${token}` }
    Promise.all([
      fetch(`${api}/profile`, { headers }).then((response) => response.json()),
      fetch(`${api}/academics`, { headers }).then((response) => response.json()),
      fetch(`${api}/skills`, { headers }).then((response) => response.json()),
      fetch(`${api}/projects`, { headers }).then((response) => response.json()),
      fetch(`${api}/interviews`, { headers }).then((response) => response.json()),
    ]).then(([profileResult, academicResult, skillResult, projectResult, interviewResult]) => {
      const academics = academicResult.success ? academicResult.data : []
      const scores = academics.flatMap((record) => (record.assessments || []).map((item) => item.maximum > 0 ? (item.obtained / item.maximum) * 100 : null)).filter((value) => value !== null)
      const academic = scores.length ? Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length) : null
      const skills = skillResult.success ? skillResult.data : []
      const technical = skills.length ? Math.round(skills.reduce((sum, skill) => sum + (skill.proficiency || 0), 0) / skills.length) : null
      const projects = projectResult.success ? projectResult.data : []
      const project = projects.length ? Math.min(100, Math.round(projects.reduce((sum, item) => sum + [
        item.githubUrl, item.liveUrl, item.description, item.technologies?.length, item.status === 'completed',
      ].filter(Boolean).length * 20, 0) / projects.length)) : null
      const interviews = interviewResult.success ? interviewResult.data : []
      const interview = interviews.length ? Math.round(interviews.reduce((sum, item) => sum + (item.score || 0), 0) / interviews.length * 10) : null
      const rows = [
        { label: 'Academics', value: academic },
        { label: 'Technical skills', value: technical },
        { label: 'Projects', value: project },
        { label: 'Interview', value: interview },
      ]
      setBreakdown(rows)
      const available = rows.filter((row) => row.value !== null)
      setOverall(available.length ? Math.round(available.reduce((sum, row) => sum + row.value, 0) / available.length) : null)
    }).catch((caught) => setError(caught.message || 'Unable to load readiness data.'))
      .finally(() => setLoading(false))
  }, [])

  return <>
    <PageHeader title="Readiness Analytics" subtitle="Scores are calculated only from saved student records." />
    {loading ? <LoadingSkeleton rows={2} /> : error ? <ErrorState message={error} /> : <>
      <ReadinessScoreCard score={overall} breakdown={breakdown} summary="A current readiness indicator based only on available academic, skill, project, and interview evidence." />
      <div style={{ marginTop: 12 }}>
        <PerformanceChart
          title="Career readiness breakdown"
          type="bar"
          data={breakdown.filter((item) => item.value !== null).map((item) => ({ name: item.label, value: item.value }))}
        />
      </div>
      <Card style={{ marginTop: 12 }}><h2>How this score is calculated</h2><p className="body-text">Available areas contribute equally to the overall score. Missing areas are excluded rather than treated as zero, so the result reflects evidence on record and remains a readiness indicator rather than a placement prediction.</p></Card>
    </>}
  </>
}

function SettingsPage() {
  const navigate = useNavigate()
  const [preferences, setPreferences] = useState(() => {
    try {
      return {
        reminders: true,
        assessmentUpdates: true,
        aiInsights: true,
        reducedMotion: false,
        ...(JSON.parse(localStorage.getItem('studentpulse_preferences') || '{}')),
      }
    } catch {
      return { reminders: true, assessmentUpdates: true, aiInsights: true, reducedMotion: false }
    }
  })
  const [saved, setSaved] = useState(false)

  const updatePreference = (key) => {
    setPreferences((current) => ({ ...current, [key]: !current[key] }))
    setSaved(false)
  }
  const save = () => {
    localStorage.setItem('studentpulse_preferences', JSON.stringify(preferences))
    document.documentElement.dataset.reducedMotion = String(preferences.reducedMotion)
    setSaved(true)
  }
  const signOut = () => {
    localStorage.removeItem('studentpulse_token')
    navigate('/login')
  }

  return <>
    <PageHeader title="Settings" subtitle="Manage account preferences and notification settings." />
    <div className="settings-layout">
      <Card>
        <p className="eyebrow">PREFERENCES</p>
        <h2 className="settings-title">Notifications</h2>
        <p className="body-text">Choose which in-app updates you want to see.</p>
        <div className="settings-options">
          {[
            ['reminders', 'Learning reminders', 'Updates about upcoming study tasks and milestones.'],
            ['assessmentUpdates', 'Assessment updates', 'Updates when you add academic assessment results.'],
            ['aiInsights', 'AI guidance updates', 'Show notices when new career or roadmap guidance is available.'],
          ].map(([key, title, description]) => <label className="settings-option" key={key}>
            <span><b>{title}</b><small>{description}</small></span>
            <input type="checkbox" checked={preferences[key]} onChange={() => updatePreference(key)} />
          </label>)}
        </div>
      </Card>
      <Card>
        <p className="eyebrow">ACCESSIBILITY</p>
        <h2 className="settings-title">Motion</h2>
        <label className="settings-option">
          <span><b>Reduce motion</b><small>Limit animated transitions and movement.</small></span>
          <input type="checkbox" checked={preferences.reducedMotion} onChange={() => updatePreference('reducedMotion')} />
        </label>
      </Card>
      <Card className="settings-account">
        <p className="eyebrow">ACCOUNT</p>
        <h2 className="settings-title">Session</h2>
        <p className="body-text">Sign out from this browser. Your saved StudentPulse data remains in your account.</p>
        <Button variant="secondary" onClick={signOut}>Sign out</Button>
      </Card>
    </div>
    <div className="settings-save">
      {saved && <p className="status" role="status">Settings saved on this device.</p>}
      <Button onClick={save}>Save settings</Button>
    </div>
  </>
}

function DesignSystem() {
  return <>
    <PageHeader title="Design System" subtitle="Core component states for visual verification." />
    <div className="design-grid"><Card><h3>Buttons</h3><div className="inline-actions"><Button>Primary</Button><Button variant="secondary">Secondary</Button><Button disabled>Disabled</Button></div></Card><Card><h3>Progress</h3><div className="progress wide"><span style={{ width: '64%' }} /></div></Card><Card><h3>Empty state</h3><EmptyState title="No records" description="This is the standard empty state." /></Card></div>
  </>
}

function AuthPage({ mode }) {
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()
  const submit = async (event) => {
    event.preventDefault()
    setLoading(true); setError('')
    try {
      if (mode === 'forgot') {
        const payload = await apiRequest('/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email: form.email }),
        })
        setError(payload.data.resetToken
          ? `Development reset token: ${payload.data.resetToken}`
          : 'If the account exists, reset instructions have been generated.')
        return
      }
      const payload = await apiRequest(`/auth/${mode === 'register' ? 'register' : 'login'}`, {
        method: 'POST',
        body: JSON.stringify(form),
      })
      localStorage.setItem('studentpulse_token', payload.data.token)
      navigate(payload.data.user.onboardingComplete ? '/dashboard' : '/onboarding')
    } catch (caught) { setError(caught.message) } finally { setLoading(false) }
  }
  return <main className="auth-shell"><section className="auth-brand"><div className="brand"><span className="brand-mark">S</span><span>StudentPulse AI</span></div><h1>Turn evidence into career readiness.</h1><p>Academic, technical, project, and interview signals in one clear view.</p></section><section className="auth-form"><Card className="auth-card"><p className="eyebrow">{mode === 'register' ? 'CREATE ACCOUNT' : mode === 'forgot' ? 'ACCOUNT RECOVERY' : 'WELCOME BACK'}</p><h1>{mode === 'register' ? 'Start your journey' : mode === 'forgot' ? 'Reset password' : 'Sign in'}</h1><form onSubmit={submit}>
    {mode === 'register' && <label>Full name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>}
    <label>Email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></label>
    {mode !== 'forgot' && <label>Password<input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} minLength={8} required /></label>}
    {error && <p className={error.startsWith('Development reset token') || error.startsWith('If the account') ? 'status' : 'error-text'} role="status">{error}</p>}<Button className="full" type="submit" disabled={loading}>{loading ? 'Please wait...' : mode === 'register' ? 'Create account' : mode === 'forgot' ? 'Generate reset request' : 'Sign in'}</Button>
  </form><p className="auth-switch">{mode === 'register' ? 'Already have an account?' : 'New to StudentPulse?' } <button onClick={() => navigate(mode === 'register' ? '/login' : '/register')}>{mode === 'register' ? 'Sign in' : 'Create account'}</button></p></Card></section></main>
}

function Landing() {
  const navigate = useNavigate()
  return <main className="landing"><nav><div className="brand"><span className="brand-mark">S</span><span>StudentPulse AI</span></div><div><Button variant="ghost" onClick={() => navigate('/login')}>Sign in</Button><Button onClick={() => navigate('/register')}>Get started</Button></div></nav><section className="hero"><div><p className="eyebrow">AI-POWERED STUDENT SUCCESS</p><h1>Know exactly what to improve next.</h1><p>StudentPulse combines academics, skill evidence, projects, and interview performance into a transparent readiness plan.</p><div className="hero-actions"><Button onClick={() => navigate('/register')}>Create free account</Button><Button variant="secondary" onClick={() => navigate('/dashboard')}>View workspace</Button></div></div><Card className="hero-card"><p>READINESS OVERVIEW</p><strong>Ready to grow</strong><div className="radar-bars">{[72, 58, 64, 48, 55].map((value, index) => <span key={index} style={{ height: `${value}%` }} />)}</div></Card></section></main>
}

export default function App() {
  return <Routes>
    <Route path="/" element={<Landing />} />
    <Route path="/login" element={<AuthPage mode="login" />} />
    <Route path="/register" element={<AuthPage mode="register" />} />
    <Route path="/forgot-password" element={<AuthPage mode="forgot" />} />
    <Route path="*" element={<Shell />} />
  </Routes>
}
