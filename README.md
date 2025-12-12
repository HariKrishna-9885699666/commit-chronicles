# 🏰 Commit Chronicles

Transform your Git history into epic narratives! Auto-generate visual timelines and D&D-style stories from commits. A full-stack monorepo built with FastAPI, React, and Supabase.

![Status](https://img.shields.io/badge/status-active-success.svg)
![License](https://img.shields.io/badge/license-MIT-blue.svg)

## ✨ Features

- 📖 **Epic D&D-Style Stories** - Transform commit history into legendary tales
- 🏆 **Hall of Heroes** - Leaderboard showcasing top contributors with medals
- ⏳ **Timeline of Legends** - Beautiful animated timeline of commits over time
- 💾 **Recent Commits** - Detailed view with messages, authors, avatars, and PR links
- 📊 **Visual Analytics** - Stats cards showing commits, contributors, and activity
- 🎨 **Stunning UI** - Gradient themes, animations, and responsive design
- 🚀 **Background Processing** - Queue-based analysis with Redis and RQ
- 💾 **Persistent Storage** - Analysis results stored in Supabase PostgreSQL

## 🏗️ Architecture

```
commit-chronicles/
├── apps/
│   ├── backend/          # FastAPI + Redis + RQ Worker
│   │   ├── api/          # REST API endpoints
│   │   └── worker/       # Background task processing
│   └── frontend/         # React + TypeScript + Vite
├── packages/             # Shared packages
├── supabase/            # Database migrations
└── infra/               # Docker & deployment configs
```

## 🛠️ Tech Stack

### Backend
- **FastAPI** - Modern Python web framework
- **Redis** - In-memory data store for job queue
- **RQ (Redis Queue)** - Background job processing
- **Supabase** - PostgreSQL database & auth
- **httpx** - Async HTTP client for GitHub API

### Frontend
- **React 19** - UI library
- **TypeScript** - Type safety
- **Vite** - Build tool & dev server
- **Bootstrap 5** - CSS framework
- **Framer Motion** - Animations

## 📋 Prerequisites

- **Node.js** 18+ and npm
- **Python** 3.12+
- **Redis** (for job queue)
- **Supabase Account** (free tier works)

## 🚀 Quick Start

### 1. Clone the Repository

```bash
git clone https://github.com/HariKrishna-9885699666/commit-chronicles.git
cd commit-chronicles
```

### 2. Backend Setup

```bash
cd apps/backend

# Create virtual environment
python3 -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Create .env file
cat > .env << EOF
REDIS_URL=redis://localhost:6379
OBJC_DISABLE_INITIALIZE_FORK_SAFETY=YES  # macOS only
SUPABASE_URL=your_supabase_url
SUPABASE_KEY=your_supabase_anon_key
EOF
```

### 3. Frontend Setup

```bash
cd apps/frontend

# Install dependencies
npm install

# Create .env file
cat > .env << EOF
VITE_API_URL=http://localhost:8000
EOF
```

### 4. Database Setup

**Option A: Cloud Supabase (Recommended)**

1. Go to [supabase.com](https://supabase.com) and create a project
2. Run the migration SQL from `supabase/migrations/20250101000000_initial_schema.sql` in SQL Editor
3. Copy your Project URL and anon key to backend `.env`

**Option B: Local Supabase (requires Docker)**

```bash
supabase start
supabase db push
```

### 5. Install & Start Redis

```bash
# macOS
brew install redis
brew services start redis

# Or run manually
redis-server
```

### 6. Run the Application

Open **3 terminal windows**:

**Terminal 1: Backend API**
```bash
cd apps/backend
source venv/bin/activate
uvicorn api.main:app --reload --host 0.0.0.0 --port 8000
```

**Terminal 2: Background Worker**
```bash
cd apps/backend
source venv/bin/activate
export OBJC_DISABLE_INITIALIZE_FORK_SAFETY=YES  # macOS only
rq worker --with-scheduler
```

**Terminal 3: Frontend**
```bash
cd apps/frontend
npm run dev
```

### 7. Access the Application

- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:8000
- **API Docs**: http://localhost:8000/docs

## 📖 Usage

1. Open the frontend at http://localhost:5173
2. Enter a GitHub repository URL or `owner/repo` format
   - Example: `facebook/react` or `https://github.com/facebook/react`
3. Click **"Analyze Repo"**
4. Watch the real-time progress as it:
   - Fetches commits from GitHub
   - Analyzes contributors and timeline
   - Generates D&D-style narrative
   - Displays beautiful visualizations

## 🎯 API Endpoints

### `POST /repo/{owner}/{repo}/refresh`
Trigger background analysis of a repository

**Response:**
```json
{
  "status": "queued",
  "job_id": "uuid"
}
```

### `GET /jobs/{job_id}`
Get status and results of a background job

**Response:**
```json
{
  "job_id": "uuid",
  "status": "finished",
  "result": {
    "success": true,
    "repo": "owner/repo",
    "commits_analyzed": 100,
    "story_preview": "🏰 THE CHRONICLES OF...",
    "analysis": {...},
    "commits": [...]
  }
}
```

## 🎨 UI Components

### Hero Stats
Three cards showing:
- ⚔️ Total commits forged
- 🛡️ Number of brave heroes (contributors)
- 📜 Epic chapters (months of activity)

### The Chronicle
D&D-style narrative with medieval theming and purple gradient background

### Hall of Heroes
Contributor leaderboard with:
- 👑 Gold medal for top contributor
- 🥈 Silver for second place
- 🥉 Bronze for third place
- Progress bars showing relative contributions

### Timeline of Legends
Animated timeline showing commit activity over time with:
- 🔥 Fire icons for epic months (>70% of peak activity)
- ⚡ Lightning for active periods
- Gradient progress bars with shine effects
- Timeline connectors between periods
- Summary statistics

### Recent Commits
Detailed commit list featuring:
- Author avatars
- Commit messages
- Relative timestamps ("2 hours ago")
- SHA links to GitHub
- PR numbers with direct links

## 🔧 Configuration

### Environment Variables

**Backend (`apps/backend/.env`)**
```env
REDIS_URL=redis://localhost:6379
OBJC_DISABLE_INITIALIZE_FORK_SAFETY=YES  # macOS only
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your-anon-key
```

**Frontend (`apps/frontend/.env`)**
```env
VITE_API_URL=http://localhost:8000
```

## 🐛 Troubleshooting

### macOS Fork Safety Error
If you see `objc[XXX]: +[NSNumber initialize] may have been in progress`, add to your environment:
```bash
export OBJC_DISABLE_INITIALIZE_FORK_SAFETY=YES
```

### Redis Connection Error
Ensure Redis is running:
```bash
redis-cli ping  # Should return PONG
```

### Port Already in Use
Change ports in the respective commands or kill existing processes:
```bash
lsof -ti:8000 | xargs kill  # Kill process on port 8000
lsof -ti:5173 | xargs kill  # Kill process on port 5173
```

### Worker Not Processing Jobs
1. Check Redis is running
2. Ensure `.env` has correct `REDIS_URL`
3. Restart the worker terminal

## 📦 Production Deployment

### Using Docker

```bash
# Build images
docker-compose build

# Start all services
docker-compose up -d
```

### Manual Deployment

1. Set production environment variables
2. Build frontend: `cd apps/frontend && npm run build`
3. Serve frontend static files
4. Run backend with gunicorn: `gunicorn api.main:app -w 4 -k uvicorn.workers.UvicornWorker`
5. Run RQ worker: `rq worker`
6. Configure reverse proxy (nginx/caddy)

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Commit changes: `git commit -m 'Add amazing feature'`
4. Push to branch: `git push origin feature/amazing-feature`
5. Open a Pull Request

## 📝 License

This project is licensed under the MIT License.

## 🙏 Acknowledgments

- GitHub API for commit data
- Supabase for database & auth
- FastAPI for the amazing Python framework
- React & Vite for frontend tooling

## 📧 Contact

Hari Krishna - [@HariKrishna-9885699666](https://github.com/HariKrishna-9885699666)

Project Link: [https://github.com/HariKrishna-9885699666/commit-chronicles](https://github.com/HariKrishna-9885699666/commit-chronicles)

---

⭐ **Star this repo if you find it useful!**
