import os
from datetime import datetime
from redis import Redis
from rq import Queue

redis_url = os.getenv("REDIS_URL", "redis://localhost:6379")
conn = Redis.from_url(redis_url)
q = Queue(connection=conn)

# Lazy imports to avoid loading issues
def get_supabase_client():
    """Lazy load Supabase client"""
    try:
        from supabase import create_client
        supabase_url = os.getenv("SUPABASE_URL")
        supabase_key = os.getenv("SUPABASE_KEY")
        if supabase_url and supabase_key:
            return create_client(supabase_url, supabase_key)
    except Exception as e:
        print(f"Failed to create Supabase client: {e}")
    return None

def process_repo(repo_id: str, user_id: str):
    """
    Background task to process a repository.
    Fetches commits from GitHub and stores analysis in Supabase.
    """
    print(f"Processing repo {repo_id} for user {user_id}")
    
    owner, repo = repo_id.split('/')
    
    try:
        # 1. Fetch commits from GitHub API
        commits = fetch_github_commits(owner, repo)
        
        # 2. Analyze commits (group by time periods, extract stats)
        analysis = analyze_commits(commits)
        
        # 3. Generate D&D-style story
        story = generate_story(repo_id, analysis)
        
        # 4. Store in Supabase
        supabase = get_supabase_client()
        if supabase:
            store_analysis(supabase, repo_id, owner, repo, analysis, story)
        
        return {
            "success": True,
            "repo": repo_id,
            "commits_analyzed": len(commits),
            "story_preview": story[:200] + "..." if len(story) > 200 else story,
            "analysis": analysis,
            "commits": format_commits(commits[:30], owner, repo)  # Return top 30 commits with details
        }
        
    except Exception as e:
        print(f"Error processing repo {repo_id}: {str(e)}")
        return {
            "success": False,
            "error": str(e)
        }

def fetch_github_commits(owner: str, repo: str, max_commits: int = 100):
    """Fetch recent commits from GitHub API"""
    import httpx
    
    url = f"https://api.github.com/repos/{owner}/{repo}/commits"
    
    with httpx.Client() as client:
        response = client.get(
            url,
            params={"per_page": max_commits},
            headers={"Accept": "application/vnd.github.v3+json"},
            timeout=30.0
        )
        response.raise_for_status()
        return response.json()

def analyze_commits(commits):
    """Analyze commits and extract meaningful patterns"""
    if not commits:
        return {"total": 0, "authors": [], "timeline": [], "commits": []}
    
    # Extract unique authors
    authors = {}
    for commit in commits:
        author = commit.get("commit", {}).get("author", {}).get("name", "Unknown")
        authors[author] = authors.get(author, 0) + 1
    
    # Group by month
    timeline = {}
    for commit in commits:
        date_str = commit.get("commit", {}).get("author", {}).get("date", "")
        if date_str:
            date = datetime.fromisoformat(date_str.replace("Z", "+00:00"))
            month_key = date.strftime("%Y-%m")
            timeline[month_key] = timeline.get(month_key, 0) + 1
    
    return {
        "total": len(commits),
        "authors": [{"name": k, "commits": v} for k, v in sorted(authors.items(), key=lambda x: x[1], reverse=True)[:10]],
        "timeline": [{"month": k, "commits": v} for k, v in sorted(timeline.items())],
        "latest_commit": commits[0].get("commit", {}).get("message", "") if commits else ""
    }

def format_commits(commits, owner, repo):
    """Format commits for frontend display"""
    formatted = []
    for commit in commits:
        commit_data = commit.get("commit", {})
        message = commit_data.get("message", "")
        
        # Extract PR number from commit message if present
        pr_number = None
        import re
        pr_match = re.search(r'#(\d+)', message)
        if pr_match:
            pr_number = pr_match.group(1)
        
        # Also check for merge commit patterns
        merge_match = re.search(r'Merge pull request #(\d+)', message)
        if merge_match:
            pr_number = merge_match.group(1)
        
        formatted.append({
            "sha": commit.get("sha", "")[:7],  # Short SHA
            "message": message.split('\n')[0][:100],  # First line, max 100 chars
            "author": {
                "name": commit_data.get("author", {}).get("name", "Unknown"),
                "avatar": commit.get("author", {}).get("avatar_url", "") if commit.get("author") else ""
            },
            "date": commit_data.get("author", {}).get("date", ""),
            "url": commit.get("html_url", ""),
            "pr_number": pr_number,
            "pr_url": f"https://github.com/{owner}/{repo}/pull/{pr_number}" if pr_number else None
        })
    
    return formatted

def generate_story(repo_id: str, analysis):
    """Generate a D&D-style narrative from commit data"""
    total = analysis.get("total", 0)
    authors = analysis.get("authors", [])
    
    if not authors:
        return f"The chronicles of {repo_id} remain unwritten..."
    
    top_author = authors[0]["name"] if authors else "Unknown Hero"
    
    story = f"""
🏰 THE CHRONICLES OF {repo_id.upper()}

In the realm of code, a legendary quest unfolds...

Chapter I: The Genesis
The brave developer {top_author} embarked on an epic journey, wielding the power of commits.
Through {total} magical incantations, they shaped reality itself.

Chapter II: The Fellowship
"""
    
    if len(authors) > 1:
        story += f"{len(authors)} valiant heroes joined the quest:\n"
        for author in authors[:5]:
            story += f"  ⚔️ {author['name']} - {author['commits']} commits forged in battle\n"
    else:
        story += f"The lone warrior {top_author} fought valiantly, crafting the codebase single-handedly.\n"
    
    story += f"""
Chapter III: The Timeline
Across the sands of time, their legend grew...
"""
    
    timeline = analysis.get("timeline", [])
    if timeline:
        recent_months = timeline[-3:] if len(timeline) >= 3 else timeline
        for period in recent_months:
            story += f"  📅 {period['month']}: {period['commits']} commits of power\n"
    
    story += f"""
Epilogue:
The quest continues, as {repo_id} evolves into legend...
Latest incantation: "{analysis.get('latest_commit', 'Unknown')[:100]}"
"""
    
    return story.strip()

def store_analysis(supabase, repo_id: str, owner: str, repo: str, analysis, story):
    """Store analysis results in Supabase"""
    try:
        # Check if repo exists, create if not
        repo_result = supabase.table("repositories").select("id").eq("owner", owner).eq("name", repo).execute()
        
        if repo_result.data:
            repo_db_id = repo_result.data[0]["id"]
        else:
            # Create new repository record
            new_repo = supabase.table("repositories").insert({
                "name": repo,
                "owner": owner,
                "url": f"https://github.com/{repo_id}"
            }).execute()
            repo_db_id = new_repo.data[0]["id"]
        
        # Create analysis snapshot
        supabase.table("analysis_snapshots").insert({
            "repo_id": repo_db_id,
            "era_data": analysis,
            "generated_story": story,
            "version": 1
        }).execute()
        
        print(f"Stored analysis for {repo_id} in Supabase")
        
    except Exception as e:
        print(f"Failed to store in Supabase: {str(e)}")

