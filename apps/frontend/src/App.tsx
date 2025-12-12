import { Routes, Route } from 'react-router-dom'
import { useState, useEffect } from 'react'
import './App.css'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

function App() {
  return (
    <div className="container py-4">
      <header className="pb-3 mb-4 border-bottom">
        <a href="/" className="d-flex align-items-center text-dark text-decoration-none">
          <span className="fs-4">Commit Chronicles</span>
        </a>
      </header>

      <main>
        <Routes>
          <Route path="/" element={<Home />} />
        </Routes>
      </main>

      <footer className="pt-3 mt-4 text-muted border-top">
        &copy; 2025 Commit Chronicles
      </footer>
    </div>
  )
}

function Home() {
  const [repoUrl, setRepoUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<any>(null)
  const [error, setError] = useState<string | null>(null)
  const [jobStatus, setJobStatus] = useState<any>(null)

  // Update page title based on state
  useEffect(() => {
    if (jobStatus?.result?.repo) {
      document.title = `${jobStatus.result.repo} - Commit Chronicles`
    } else if (loading) {
      document.title = 'Analyzing... - Commit Chronicles'
    } else {
      document.title = 'Commit Chronicles - Transform Git History into Epic Narratives'
    }
  }, [jobStatus, loading])

  // Poll for job status
  useEffect(() => {
    if (!result?.job_id) return

    const pollInterval = setInterval(async () => {
      try {
        const response = await fetch(`${API_URL}/jobs/${result.job_id}`)
        if (!response.ok) return
        
        const status = await response.json()
        setJobStatus(status)
        
        // Stop polling if job is finished or failed
        if (status.status === 'finished' || status.status === 'failed') {
          clearInterval(pollInterval)
        }
      } catch (err) {
        console.error('Failed to fetch job status:', err)
      }
    }, 2000) // Poll every 2 seconds

    return () => clearInterval(pollInterval)
  }, [result?.job_id])

  const handleAnalyze = async () => {
    if (!repoUrl.trim()) {
      setError('Please enter a repository URL')
      return
    }

    setLoading(true)
    setError(null)
    setResult(null)

    try {
      // Extract repo ID from URL (e.g., owner/repo from github URL)
      const repoId = extractRepoId(repoUrl)
      const [owner, repo] = repoId.split('/')
      
      if (!owner || !repo) {
        throw new Error('Invalid repository format. Expected: owner/repo')
      }
      
      const response = await fetch(`${API_URL}/repo/${owner}/${repo}/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      })

      if (!response.ok) {
        throw new Error(`Failed to analyze repo: ${response.statusText}`)
      }

      const data = await response.json()
      setResult(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to analyze repository')
    } finally {
      setLoading(false)
    }
  }

  const extractRepoId = (url: string): string => {
    // Simple extraction - assumes format like github.com/owner/repo
    const match = url.match(/github\.com\/([^\/]+\/[^\/]+?)(?:\.git)?$/)
    if (match) {
      return match[1]
    }
    // If not a URL, assume it's already in owner/repo format
    return url
  }

  return (
    <div className="p-5 mb-4 bg-light rounded-3">
      <div className="container-fluid py-5">
        <h1 className="display-5 fw-bold">Welcome to Commit Chronicles</h1>
        <p className="col-md-8 fs-4">Your repository's story, told through code.</p>
        
        <div className="row mt-4">
          <div className="col-md-8">
            <div className="input-group input-group-lg">
              <input
                type="text"
                className="form-control"
                placeholder="Enter GitHub repository URL or owner/repo"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAnalyze()}
                disabled={loading}
              />
              <button 
                className="btn btn-primary" 
                type="button"
                onClick={handleAnalyze}
                disabled={loading}
              >
                {loading ? (
                  <>
                    <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                    Analyzing...
                  </>
                ) : (
                  'Analyze Repo'
                )}
              </button>
            </div>
            <small className="text-muted d-block mt-2">
              Example: https://github.com/facebook/react or facebook/react
            </small>
          </div>
        </div>

        {error && (
          <div className="alert alert-danger mt-4" role="alert">
            {error}
          </div>
        )}

        {result && (
          <div className="mt-4">
            <div className={`alert ${jobStatus?.status === 'failed' || jobStatus?.result?.success === false ? 'alert-danger' : jobStatus?.status === 'finished' ? 'alert-success' : 'alert-info'}`} role="alert">
              <h5 className="alert-heading">
                {jobStatus?.status === 'failed' || jobStatus?.result?.success === false ? '❌ Analysis Failed' : 
                 jobStatus?.status === 'finished' ? '✅ Analysis Complete!' : 
                 '⏳ Analyzing Repository...'}
              </h5>
              <p className="mb-1">Job ID: <code>{result.job_id}</code></p>
              <p className="mb-1">Status: <strong>{jobStatus?.status || result.status}</strong></p>
              
              {jobStatus?.status === 'started' && (
                <div className="mt-2">
                  <div className="spinner-border spinner-border-sm me-2" role="status">
                    <span className="visually-hidden">Loading...</span>
                  </div>
                  Processing...
                </div>
              )}
              
              {/* Display errors from either jobStatus.error or jobStatus.result.error */}
              {(jobStatus?.error || jobStatus?.result?.error) && (
                <div className="mt-3 p-3 bg-light border border-danger rounded">
                  <div className="d-flex align-items-start">
                    <span className="fs-3 me-3">⚠️</span>
                    <div className="flex-grow-1">
                      <h6 className="text-danger mb-2">Error Details:</h6>
                      <pre className="mb-0 text-danger small" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                        {jobStatus?.error || jobStatus?.result?.error}
                      </pre>
                      {(jobStatus?.result?.error?.includes('rate limit') || jobStatus?.error?.includes('rate limit')) && (
                        <div className="mt-3 alert alert-warning mb-0">
                          <strong>💡 GitHub Rate Limit Exceeded</strong>
                          <p className="mb-2 small">The GitHub API has rate limits:</p>
                          <ul className="small mb-2">
                            <li><strong>Unauthenticated:</strong> 60 requests/hour</li>
                            <li><strong>Authenticated:</strong> 5,000 requests/hour</li>
                          </ul>
                          <p className="mb-0 small">
                            <strong>Solution:</strong> Add a GitHub Personal Access Token to increase your rate limit.
                            Set <code>GITHUB_TOKEN</code> in your backend .env file.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
              
              {jobStatus?.result && jobStatus.result.success && (
                <div className="mt-3">
                  <AnalysisResults data={jobStatus.result} />
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function AnalysisResults({ data }: { data: any }) {
  const { repo, commits_analyzed, story_preview, analysis } = data
  
  const getRelativeTime = (date: Date) => {
    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    const diffSec = Math.floor(diffMs / 1000)
    const diffMin = Math.floor(diffSec / 60)
    const diffHour = Math.floor(diffMin / 60)
    const diffDay = Math.floor(diffHour / 24)
    const diffMonth = Math.floor(diffDay / 30)
    const diffYear = Math.floor(diffDay / 365)
    
    if (diffYear > 0) return `${diffYear} year${diffYear > 1 ? 's' : ''} ago`
    if (diffMonth > 0) return `${diffMonth} month${diffMonth > 1 ? 's' : ''} ago`
    if (diffDay > 0) return `${diffDay} day${diffDay > 1 ? 's' : ''} ago`
    if (diffHour > 0) return `${diffHour} hour${diffHour > 1 ? 's' : ''} ago`
    if (diffMin > 0) return `${diffMin} minute${diffMin > 1 ? 's' : ''} ago`
    return 'just now'
  }
  
  return (
    <div className="analysis-results mt-4">
      {/* Hero Stats */}
      <div className="row g-3 mb-4">
        <div className="col-md-4">
          <div className="card border-primary h-100">
            <div className="card-body text-center">
              <div className="display-4 text-primary">⚔️</div>
              <h3 className="h2 fw-bold">{commits_analyzed}</h3>
              <p className="text-muted mb-0">Commits Forged</p>
            </div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="card border-success h-100">
            <div className="card-body text-center">
              <div className="display-4 text-success">🛡️</div>
              <h3 className="h2 fw-bold">{analysis.authors?.length || 0}</h3>
              <p className="text-muted mb-0">Brave Heroes</p>
            </div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="card border-warning h-100">
            <div className="card-body text-center">
              <div className="display-4 text-warning">📜</div>
              <h3 className="h2 fw-bold">{analysis.timeline?.length || 0}</h3>
              <p className="text-muted mb-0">Epic Chapters</p>
            </div>
          </div>
        </div>
      </div>

      {/* The Chronicle Story */}
      <div className="card border-0 shadow-lg mb-4" style={{ background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' }}>
        <div className="card-body text-white p-4">
          <h3 className="card-title mb-3">
            <span className="fs-2">📖</span> The Chronicle
          </h3>
          <pre className="text-white mb-0" style={{ 
            whiteSpace: 'pre-wrap', 
            fontFamily: 'Georgia, serif',
            fontSize: '1rem',
            lineHeight: '1.8'
          }}>
            {story_preview}
          </pre>
        </div>
      </div>

      {/* Hall of Heroes */}
      {analysis.authors && analysis.authors.length > 0 && (
        <div className="card mb-4">
          <div className="card-header bg-dark text-white">
            <h4 className="mb-0">
              <span className="me-2">🏆</span>
              Hall of Heroes
            </h4>
          </div>
          <div className="card-body">
            <div className="row g-3">
              {analysis.authors.slice(0, 10).map((author: any, idx: number) => (
                <div key={idx} className="col-md-6">
                  <div className={`d-flex align-items-center p-3 rounded ${
                    idx === 0 ? 'bg-warning bg-opacity-10 border border-warning' :
                    idx === 1 ? 'bg-secondary bg-opacity-10 border border-secondary' :
                    idx === 2 ? 'bg-danger bg-opacity-10 border border-danger' :
                    'bg-light'
                  }`}>
                    <div className="fs-1 me-3">
                      {idx === 0 ? '👑' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : '⚔️'}
                    </div>
                    <div className="flex-grow-1">
                      <div className="fw-bold">{author.name}</div>
                      <div className="text-muted small">
                        {author.commits} commit{author.commits !== 1 ? 's' : ''}
                      </div>
                    </div>
                    <div className="progress" style={{ width: '100px', height: '8px' }}>
                      <div 
                        className={`progress-bar ${
                          idx === 0 ? 'bg-warning' :
                          idx === 1 ? 'bg-secondary' :
                          idx === 2 ? 'bg-danger' :
                          'bg-primary'
                        }`}
                        style={{ width: `${(author.commits / analysis.authors[0].commits) * 100}%` }}
                      ></div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* PR Analytics */}
      {analysis.prs_per_month && analysis.prs_per_month.length > 0 && (
        <div className="card mb-4 border-0 shadow-lg">
          <div className="card-header text-white position-relative overflow-hidden" style={{
            background: 'linear-gradient(135deg, #11998e 0%, #38ef7d 100%)',
            padding: '1.5rem'
          }}>
            <div className="position-relative" style={{ zIndex: 1 }}>
              <h4 className="mb-1">
                <span className="me-2">🔀</span>
                Pull Request Analytics
              </h4>
              <small className="opacity-75">Track PR activity and top contributors</small>
            </div>
            <div className="position-absolute" style={{
              top: '-20px',
              right: '-20px',
              fontSize: '120px',
              opacity: 0.1
            }}>
              🚀
            </div>
          </div>
          <div className="card-body p-4">
            {/* Summary Cards */}
            <div className="row g-3 mb-4">
              <div className="col-md-4">
                <div className="p-3 rounded" style={{ background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' }}>
                  <div className="text-white text-center">
                    <div className="fs-2 mb-2">🎯</div>
                    <h3 className="h2 fw-bold text-white">{analysis.total_prs || 0}</h3>
                    <p className="mb-0 opacity-75">Total PRs</p>
                  </div>
                </div>
              </div>
              <div className="col-md-4">
                <div className="p-3 rounded" style={{ background: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)' }}>
                  <div className="text-white text-center">
                    <div className="fs-2 mb-2">📊</div>
                    <h3 className="h2 fw-bold text-white">{analysis.prs_per_month.length}</h3>
                    <p className="mb-0 opacity-75">Active Months</p>
                  </div>
                </div>
              </div>
              <div className="col-md-4">
                <div className="p-3 rounded" style={{ background: 'linear-gradient(135deg, #fa709a 0%, #fee140 100%)' }}>
                  <div className="text-white text-center">
                    <div className="fs-2 mb-2">📈</div>
                    <h3 className="h2 fw-bold text-white">
                      {analysis.total_prs && analysis.prs_per_month.length 
                        ? Math.round(analysis.total_prs / analysis.prs_per_month.length)
                        : 0}
                    </h3>
                    <p className="mb-0 opacity-75">Avg PRs/Month</p>
                  </div>
                </div>
              </div>
            </div>

            {/* PRs Per Month Chart */}
            <div className="mb-4">
              <h5 className="mb-3">
                <span className="me-2">📅</span>
                PRs Per Month
              </h5>
              <div className="pr-timeline">
                {analysis.prs_per_month.map((period: any, idx: number) => {
                  const maxPRs = Math.max(...analysis.prs_per_month.map((p: any) => p.prs))
                  const percentage = (period.prs / maxPRs) * 100
                  
                  return (
                    <div 
                      key={idx} 
                      className="mb-3"
                      style={{
                        animation: `fadeIn 0.5s ease-out ${idx * 0.1}s both`
                      }}
                    >
                      <div className="d-flex align-items-center justify-content-between mb-2">
                        <span className="badge bg-success" style={{ minWidth: '100px' }}>
                          {period.month}
                        </span>
                        <span className="fw-bold text-success">
                          {period.prs} PR{period.prs !== 1 ? 's' : ''}
                        </span>
                      </div>
                      <div className="position-relative" style={{ height: '30px' }}>
                        <div 
                          className="rounded-3"
                          style={{ 
                            height: '100%',
                            width: `${Math.max(percentage, 5)}%`,
                            background: 'linear-gradient(90deg, #11998e, #38ef7d)',
                            boxShadow: '0 2px 8px rgba(17, 153, 142, 0.3)',
                            transition: 'all 0.6s ease',
                            display: 'flex',
                            alignItems: 'center',
                            paddingLeft: '10px'
                          }}
                        >
                          <span className="text-white small fw-bold">
                            {percentage.toFixed(0)}%
                          </span>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Top PR Contributors */}
            {analysis.top_pr_contributors && analysis.top_pr_contributors.length > 0 && (
              <div>
                <h5 className="mb-3">
                  <span className="me-2">🌟</span>
                  Top PR Contributors
                </h5>
                <div className="row g-3">
                  {analysis.top_pr_contributors.slice(0, 10).map((contributor: any, idx: number) => (
                    <div key={idx} className="col-md-6">
                      <div className={`d-flex align-items-center p-3 rounded ${
                        idx === 0 ? 'bg-success bg-opacity-10 border border-success' :
                        idx === 1 ? 'bg-info bg-opacity-10 border border-info' :
                        idx === 2 ? 'bg-warning bg-opacity-10 border border-warning' :
                        'bg-light'
                      }`}>
                        <div className="fs-1 me-3">
                          {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : '🔀'}
                        </div>
                        <div className="flex-grow-1">
                          <div className="fw-bold">{contributor.name}</div>
                          <div className="text-muted small">
                            {contributor.prs} PR{contributor.prs !== 1 ? 's' : ''}
                          </div>
                        </div>
                        <div className="progress" style={{ width: '100px', height: '8px' }}>
                          <div 
                            className={`progress-bar ${
                              idx === 0 ? 'bg-success' :
                              idx === 1 ? 'bg-info' :
                              idx === 2 ? 'bg-warning' :
                              'bg-secondary'
                            }`}
                            style={{ width: `${(contributor.prs / analysis.top_pr_contributors[0].prs) * 100}%` }}
                          ></div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Advanced PR Metrics - Last 3 Months */}
      {analysis.prs_last_3_months !== undefined && (
        <div className="card mb-4 border-0 shadow-lg">
          <div className="card-header text-white position-relative overflow-hidden" style={{
            background: 'linear-gradient(135deg, #2193b0 0%, #6dd5ed 100%)',
            padding: '1.5rem'
          }}>
            <div className="position-relative" style={{ zIndex: 1 }}>
              <h4 className="mb-1">
                <span className="me-2">📊</span>
                Advanced PR Metrics (Last 3 Months)
              </h4>
              <small className="opacity-75">Deep dive into PR frequency, code changes, and merge times</small>
            </div>
            <div className="position-absolute" style={{
              top: '-20px',
              right: '-20px',
              fontSize: '120px',
              opacity: 0.1
            }}>
              ⚡
            </div>
          </div>
          <div className="card-body p-4">
            {/* Info Alert */}
            {analysis.prs_last_3_months === 0 && (
              <div className="alert alert-info mb-4" role="alert">
                <div className="d-flex align-items-center">
                  <span className="fs-4 me-2">ℹ️</span>
                  <div>
                    <strong>Loading PR Data...</strong>
                    <div className="small">Fetching detailed PR statistics from GitHub API. This may take 30-60 seconds for active repositories.</div>
                  </div>
                </div>
              </div>
            )}
            
            {/* Key Metrics Row */}
            <div className="row g-3 mb-4">
              <div className="col-md-3">
                <div className="text-center p-3 rounded" style={{ background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' }}>
                  <div className="fs-2 text-white mb-2">📋</div>
                  <h4 className="fw-bold text-white mb-1">{analysis.prs_last_3_months || 0}</h4>
                  <small className="text-white opacity-75">PRs (3 Months)</small>
                </div>
              </div>
              <div className="col-md-3">
                <div className="text-center p-3 rounded" style={{ background: 'linear-gradient(135deg, #11998e 0%, #38ef7d 100%)' }}>
                  <div className="fs-2 text-white mb-2">➕</div>
                  <h4 className="fw-bold text-white mb-1">{analysis.total_additions?.toLocaleString() || 0}</h4>
                  <small className="text-white opacity-75">Lines Added</small>
                </div>
              </div>
              <div className="col-md-3">
                <div className="text-center p-3 rounded" style={{ background: 'linear-gradient(135deg, #ee0979 0%, #ff6a00 100%)' }}>
                  <div className="fs-2 text-white mb-2">➖</div>
                  <h4 className="fw-bold text-white mb-1">{analysis.total_deletions?.toLocaleString() || 0}</h4>
                  <small className="text-white opacity-75">Lines Deleted</small>
                </div>
              </div>
              <div className="col-md-3">
                <div className="text-center p-3 rounded" style={{ background: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)' }}>
                  <div className="fs-2 text-white mb-2">⏱️</div>
                  <h4 className="fw-bold text-white mb-1">
                    {analysis.avg_time_to_merge_days ? `${analysis.avg_time_to_merge_days}d` : 'N/A'}
                  </h4>
                  <small className="text-white opacity-75">Avg Merge Time</small>
                </div>
              </div>
            </div>

            {/* PR Frequency */}
            {analysis.pr_frequency && (
              <div className="mb-4">
                <h5 className="mb-3">
                  <span className="me-2">📈</span>
                  PR Frequency Analysis
                </h5>
                <div className="row g-3 mb-3">
                  <div className="col-md-6">
                    <div className="p-3 bg-light rounded">
                      <div className="d-flex justify-content-between align-items-center">
                        <span className="text-muted">Average PRs per Week</span>
                        <span className="h4 mb-0 fw-bold text-primary">{analysis.pr_frequency.avg_per_week || 0}</span>
                      </div>
                    </div>
                  </div>
                  <div className="col-md-6">
                    <div className="p-3 bg-light rounded">
                      <div className="d-flex justify-content-between align-items-center">
                        <span className="text-muted">Net Code Change</span>
                        <span className={`h4 mb-0 fw-bold ${analysis.net_change >= 0 ? 'text-success' : 'text-danger'}`}>
                          {analysis.net_change >= 0 ? '+' : ''}{analysis.net_change?.toLocaleString() || 0}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* PR Size Distribution */}
            {analysis.pr_size_distribution && (
              <div className="mb-4">
                <h5 className="mb-3">
                  <span className="me-2">📏</span>
                  PR Size Distribution
                </h5>
                <div className="row g-3">
                  <div className="col-md-4">
                    <div className="p-3 border border-success rounded">
                      <div className="d-flex align-items-center">
                        <div className="fs-3 me-3">🟢</div>
                        <div>
                          <div className="fw-bold">Small PRs</div>
                          <div className="text-muted small">&lt; 100 lines</div>
                          <div className="h4 mb-0 text-success">{analysis.pr_size_distribution.small || 0}</div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="col-md-4">
                    <div className="p-3 border border-warning rounded">
                      <div className="d-flex align-items-center">
                        <div className="fs-3 me-3">🟡</div>
                        <div>
                          <div className="fw-bold">Medium PRs</div>
                          <div className="text-muted small">100-500 lines</div>
                          <div className="h4 mb-0 text-warning">{analysis.pr_size_distribution.medium || 0}</div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="col-md-4">
                    <div className="p-3 border border-danger rounded">
                      <div className="d-flex align-items-center">
                        <div className="fs-3 me-3">🔴</div>
                        <div>
                          <div className="fw-bold">Large PRs</div>
                          <div className="text-muted small">&gt; 500 lines</div>
                          <div className="h4 mb-0 text-danger">{analysis.pr_size_distribution.large || 0}</div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Merge Time Insights */}
            {(analysis.fastest_merge || analysis.slowest_merge) && (
              <div>
                <h5 className="mb-3">
                  <span className="me-2">⏰</span>
                  Merge Time Insights
                </h5>
                <div className="row g-3">
                  {analysis.fastest_merge && (
                    <div className="col-md-6">
                      <div className="card border-success">
                        <div className="card-body">
                          <div className="d-flex align-items-center mb-2">
                            <span className="fs-3 me-2">🚀</span>
                            <h6 className="mb-0 text-success">Fastest Merge</h6>
                          </div>
                          <p className="mb-2 small">{analysis.fastest_merge.title}</p>
                          <div className="d-flex justify-content-between align-items-center">
                            <span className="badge bg-success">PR #{analysis.fastest_merge.pr_number}</span>
                            <span className="fw-bold text-success">
                              {analysis.fastest_merge.days < 1 
                                ? `${analysis.fastest_merge.hours.toFixed(1)} hours`
                                : `${analysis.fastest_merge.days.toFixed(1)} days`}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                  {analysis.slowest_merge && (
                    <div className="col-md-6">
                      <div className="card border-warning">
                        <div className="card-body">
                          <div className="d-flex align-items-center mb-2">
                            <span className="fs-3 me-2">🐢</span>
                            <h6 className="mb-0 text-warning">Slowest Merge</h6>
                          </div>
                          <p className="mb-2 small">{analysis.slowest_merge.title}</p>
                          <div className="d-flex justify-content-between align-items-center">
                            <span className="badge bg-warning">PR #{analysis.slowest_merge.pr_number}</span>
                            <span className="fw-bold text-warning">
                              {analysis.slowest_merge.days.toFixed(1)} days
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Timeline of Legends */}
      {analysis.timeline && analysis.timeline.length > 0 && (
        <div className="card mb-4 border-0 shadow-lg">
          <div className="card-header text-white position-relative overflow-hidden" style={{
            background: 'linear-gradient(135deg, #1e3c72 0%, #2a5298 100%)',
            padding: '1.5rem'
          }}>
            <div className="position-relative" style={{ zIndex: 1 }}>
              <h4 className="mb-1">
                <span className="me-2">⏳</span>
                Timeline of Legends
              </h4>
              <small className="opacity-75">Journey through the ages of commits</small>
            </div>
            <div className="position-absolute" style={{
              top: '-20px',
              right: '-20px',
              fontSize: '120px',
              opacity: 0.1
            }}>
              📜
            </div>
          </div>
          <div className="card-body p-4">
            <div className="timeline-legends">
              {analysis.timeline.map((period: any, idx: number) => {
                const maxCommits = Math.max(...analysis.timeline.map((p: any) => p.commits))
                const percentage = (period.commits / maxCommits) * 100
                const isHighlight = percentage > 70
                
                // Generate dynamic colors based on index
                const hue = (idx * 137.5) % 360 // Golden angle for nice distribution
                
                return (
                  <div 
                    key={idx} 
                    className="timeline-item mb-4 position-relative"
                    style={{
                      animation: `slideInLeft 0.5s ease-out ${idx * 0.1}s both`
                    }}
                  >
                    {/* Timeline connector line */}
                    {idx < analysis.timeline.length - 1 && (
                      <div 
                        className="position-absolute"
                        style={{
                          left: '40px',
                          top: '45px',
                          width: '2px',
                          height: '40px',
                          background: 'linear-gradient(180deg, rgba(100,100,100,0.3) 0%, rgba(200,200,200,0.1) 100%)',
                          zIndex: 0
                        }}
                      />
                    )}
                    
                    <div className="d-flex align-items-center position-relative">
                      {/* Timeline node */}
                      <div 
                        className="timeline-node me-3 rounded-circle d-flex align-items-center justify-content-center"
                        style={{
                          minWidth: '48px',
                          height: '48px',
                          background: `linear-gradient(135deg, hsl(${hue}, 70%, 55%), hsl(${hue + 30}, 70%, 65%))`,
                          boxShadow: `0 4px 12px hsla(${hue}, 70%, 50%, 0.4)`,
                          fontSize: '1.2rem',
                          fontWeight: 'bold',
                          color: 'white',
                          zIndex: 1
                        }}
                      >
                        {isHighlight ? '🔥' : '⚡'}
                      </div>
                      
                      {/* Content */}
                      <div className="flex-grow-1">
                        <div className="d-flex align-items-center mb-2">
                          <span 
                            className="badge me-2"
                            style={{
                              background: `linear-gradient(90deg, hsl(${hue}, 70%, 50%), hsl(${hue + 30}, 70%, 60%))`,
                              fontSize: '0.9rem',
                              padding: '0.4rem 0.8rem',
                              fontWeight: 600
                            }}
                          >
                            📅 {period.month}
                          </span>
                          <span className="text-muted small">
                            {isHighlight ? '🌟 Epic Month!' : 'Active Period'}
                          </span>
                        </div>
                        
                        {/* Progress bar with gradient */}
                        <div className="position-relative" style={{ height: '40px' }}>
                          <div 
                            className="rounded-3 position-relative overflow-hidden"
                            style={{ 
                              height: '100%',
                              width: `${Math.max(percentage, 10)}%`,
                              background: `linear-gradient(90deg, 
                                hsl(${hue}, 70%, 55%), 
                                hsl(${hue + 30}, 75%, 65%), 
                                hsl(${hue + 60}, 70%, 70%))`,
                              boxShadow: `0 4px 12px hsla(${hue}, 70%, 50%, 0.3)`,
                              transition: 'all 0.6s cubic-bezier(0.4, 0, 0.2, 1)',
                              animation: `expandWidth 0.8s ease-out ${idx * 0.1}s both`
                            }}
                          >
                            {/* Shine effect */}
                            <div 
                              className="position-absolute w-100 h-100"
                              style={{
                                background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.3), transparent)',
                                animation: 'shine 2s infinite'
                              }}
                            />
                            
                            {/* Commit count inside bar */}
                            <div className="position-absolute w-100 h-100 d-flex align-items-center px-3">
                              <span className="text-white fw-bold" style={{ 
                                textShadow: '0 2px 4px rgba(0,0,0,0.3)',
                                fontSize: '1rem'
                              }}>
                                {period.commits} commit{period.commits !== 1 ? 's' : ''}
                              </span>
                            </div>
                          </div>
                          
                          {/* Percentage badge */}
                          <span 
                            className="position-absolute badge bg-dark"
                            style={{
                              right: '10px',
                              top: '50%',
                              transform: 'translateY(-50%)',
                              fontSize: '0.75rem'
                            }}
                          >
                            {percentage.toFixed(0)}%
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
            
            {/* Summary stats */}
            <div className="mt-4 pt-3 border-top">
              <div className="row text-center g-3">
                <div className="col-4">
                  <div className="text-muted small">Total Months</div>
                  <div className="h5 mb-0 fw-bold">{analysis.timeline.length}</div>
                </div>
                <div className="col-4">
                  <div className="text-muted small">Peak Activity</div>
                  <div className="h5 mb-0 fw-bold">
                    {Math.max(...analysis.timeline.map((p: any) => p.commits))} commits
                  </div>
                </div>
                <div className="col-4">
                  <div className="text-muted small">Avg Per Month</div>
                  <div className="h5 mb-0 fw-bold">
                    {Math.round(analysis.timeline.reduce((sum: number, p: any) => sum + p.commits, 0) / analysis.timeline.length)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Recent Commits */}
      {data.commits && data.commits.length > 0 && (
        <div className="card border-0 shadow-lg mb-4">
          <div className="card-header text-white position-relative" style={{
            background: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
            padding: '1.5rem'
          }}>
            <h4 className="mb-1">
              <span className="me-2">💾</span>
              Recent Commits
            </h4>
            <small className="opacity-75">Latest changes to the codebase</small>
          </div>
          <div className="card-body p-0">
            <div className="commits-list" style={{ maxHeight: '600px', overflowY: 'auto' }}>
              {data.commits.map((commit: any, idx: number) => {
                const commitDate = new Date(commit.date)
                const relativeTime = getRelativeTime(commitDate)
                
                return (
                  <div 
                    key={idx} 
                    className="commit-item border-bottom p-3"
                    style={{
                      transition: 'all 0.2s ease',
                      animation: `fadeInUp 0.3s ease-out ${idx * 0.05}s both`
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f8f9fa'}
                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                  >
                    <div className="d-flex align-items-start">
                      {/* Avatar */}
                      <div className="me-3">
                        {commit.author.avatar ? (
                          <img 
                            src={commit.author.avatar} 
                            alt={commit.author.name}
                            className="rounded-circle"
                            style={{ width: '40px', height: '40px' }}
                          />
                        ) : (
                          <div 
                            className="rounded-circle d-flex align-items-center justify-content-center bg-secondary text-white"
                            style={{ width: '40px', height: '40px', fontSize: '1.2rem' }}
                          >
                            {commit.author.name.charAt(0).toUpperCase()}
                          </div>
                        )}
                      </div>
                      
                      {/* Commit Details */}
                      <div className="flex-grow-1">
                        <div className="d-flex align-items-start justify-content-between mb-2">
                          <div className="flex-grow-1">
                            <p className="mb-1 fw-medium" style={{ fontSize: '0.95rem' }}>
                              {commit.message}
                            </p>
                            <div className="d-flex align-items-center flex-wrap gap-2 text-muted small">
                              <span className="d-flex align-items-center">
                                <span className="me-1">👤</span>
                                <strong>{commit.author.name}</strong>
                              </span>
                              <span>•</span>
                              <span className="d-flex align-items-center">
                                <span className="me-1">🕒</span>
                                {relativeTime}
                              </span>
                              <span>•</span>
                              <a 
                                href={commit.url} 
                                target="_blank" 
                                rel="noopener noreferrer"
                                className="text-decoration-none badge bg-light text-dark"
                                style={{ fontFamily: 'monospace' }}
                              >
                                {commit.sha}
                              </a>
                              {commit.pr_number && (
                                <>
                                  <span>•</span>
                                  <a 
                                    href={commit.pr_url} 
                                    target="_blank" 
                                    rel="noopener noreferrer"
                                    className="badge bg-primary text-white text-decoration-none"
                                  >
                                    <span className="me-1">🔀</span>
                                    PR #{commit.pr_number}
                                  </a>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
          <div className="card-footer bg-light text-center">
            <small className="text-muted">
              Showing {data.commits.length} of {data.commits_analyzed} total commits
            </small>
          </div>
        </div>
      )}

      {/* Latest Quest */}
      {analysis.latest_commit && (
        <div className="card border-success">
          <div className="card-header bg-success text-white">
            <h5 className="mb-0">
              <span className="me-2">✨</span>
              Latest Quest
            </h5>
          </div>
          <div className="card-body">
            <p className="mb-0 font-monospace">{analysis.latest_commit}</p>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
