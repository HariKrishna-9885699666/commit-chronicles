from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
import os
from redis import Redis
from rq import Queue
from rq.job import Job
from worker.tasks import process_repo

load_dotenv()

app = FastAPI(title="Commit Chronicles API", version="1.0.0")

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # TODO: Restrict in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Redis Connection
redis_url = os.getenv("REDIS_URL", "redis://localhost:6379")
conn = Redis.from_url(redis_url)
q = Queue(connection=conn)

@app.get("/")
async def root():
    return {"message": "Commit Chronicles API is running"}

@app.get("/health")
async def health_check():
    return {"status": "ok"}

@app.post("/repo/{owner}/{repo}/refresh")
async def refresh_repo(owner: str, repo: str):
    """
    Trigger a background job to refresh repository data.
    """
    repo_id = f"{owner}/{repo}"
    job = q.enqueue(process_repo, repo_id, "user_placeholder") # TODO: Get user from auth
    return {"status": "queued", "job_id": job.get_id()}

@app.get("/jobs/{job_id}")
async def get_job_status(job_id: str):
    """
    Get the status of a background job.
    """
    try:
        job = Job.fetch(job_id, connection=conn)
        
        response = {
            "job_id": job.get_id(),
            "status": job.get_status(),
            "created_at": job.created_at.isoformat() if job.created_at else None,
            "started_at": job.started_at.isoformat() if job.started_at else None,
            "ended_at": job.ended_at.isoformat() if job.ended_at else None,
        }
        
        if job.is_finished:
            response["result"] = job.result
        elif job.is_failed:
            response["error"] = str(job.exc_info)
            
        return response
    except Exception as e:
        raise HTTPException(status_code=404, detail=f"Job not found: {str(e)}")
