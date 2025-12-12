import os
from datetime import datetime
from redis import Redis
from rq import Queue

# Load environment variables from .env file
from dotenv import load_dotenv
load_dotenv()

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
        
        # 2. Fetch pull requests data
        pr_data = fetch_github_prs(owner, repo)
        
        # 3. Analyze commits (group by time periods, extract stats)
        analysis = analyze_commits(commits)
        
        # 4. Analyze PRs (frequency, lines, time to merge)
        pr_analysis = analyze_prs(pr_data)
        
        # Merge PR analysis into main analysis
        analysis.update(pr_analysis)
        
        # 5. Generate D&D-style story
        story = generate_story(repo_id, analysis)
        
        # 6. Store in Supabase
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
    
    # Get GitHub token if available
    github_token = os.getenv("GITHUB_TOKEN")
    headers = {"Accept": "application/vnd.github.v3+json"}
    if github_token:
        headers["Authorization"] = f"token {github_token}"
        print(f"✓ Using GitHub token (starts with: {github_token[:10]}...)")
    else:
        print("⚠️ No GitHub token found - using unauthenticated requests (60/hour limit)")
    
    with httpx.Client() as client:
        response = client.get(
            url,
            params={"per_page": max_commits},
            headers=headers,
            timeout=30.0
        )
        response.raise_for_status()
        return response.json()

def fetch_github_prs(owner: str, repo: str, max_prs: int = 50):
    """Fetch pull requests from GitHub API (last 3 months) with detailed stats"""
    import httpx
    from datetime import datetime, timedelta, timezone
    
    # Calculate date 3 months ago (timezone-aware)
    three_months_ago = datetime.now(timezone.utc) - timedelta(days=90)
    
    url = f"https://api.github.com/repos/{owner}/{repo}/pulls"
    
    # Get GitHub token if available
    github_token = os.getenv("GITHUB_TOKEN")
    headers = {"Accept": "application/vnd.github.v3+json"}
    if github_token:
        headers["Authorization"] = f"token {github_token}"
    
    all_prs = []
    
    with httpx.Client(timeout=60.0) as client:
        # Fetch merged PRs (they have the most complete data)
        try:
            response = client.get(
                url,
                params={
                    "state": "closed",
                    "per_page": min(max_prs, 50),  # Limit to avoid rate limits
                    "sort": "updated",
                    "direction": "desc"
                },
                headers=headers
            )
            response.raise_for_status()
            prs = response.json()
            
            # Filter and enrich PRs from last 3 months
            for pr in prs:
                created_at = datetime.fromisoformat(pr['created_at'].replace('Z', '+00:00'))
                if created_at >= three_months_ago:
                    # Fetch detailed PR info to get additions/deletions
                    try:
                        detail_response = client.get(
                            pr['url'],
                            headers=headers
                        )
                        detail_response.raise_for_status()
                        detailed_pr = detail_response.json()
                        
                        # Add the detailed stats to our PR
                        pr['additions'] = detailed_pr.get('additions', 0)
                        pr['deletions'] = detailed_pr.get('deletions', 0)
                        pr['changed_files'] = detailed_pr.get('changed_files', 0)
                        
                        all_prs.append(pr)
                        
                        # Log progress
                        if len(all_prs) % 10 == 0:
                            print(f"Fetched {len(all_prs)} PRs with details...")
                        
                    except Exception as e:
                        print(f"Error fetching PR #{pr.get('number')} details: {e}")
                        # Still add PR without detailed stats
                        pr['additions'] = 0
                        pr['deletions'] = 0
                        pr['changed_files'] = 0
                        all_prs.append(pr)
                        continue
            
            print(f"Total PRs fetched: {len(all_prs)}")
                
        except Exception as e:
            print(f"Error fetching PRs: {e}")
    
    return all_prs

def analyze_commits(commits):
    """Analyze commits and extract meaningful patterns"""
    if not commits:
        return {"total": 0, "authors": [], "timeline": [], "commits": []}
    
    # Extract unique authors
    authors = {}
    for commit in commits:
        author = commit.get("commit", {}).get("author", {}).get("name", "Unknown")
        authors[author] = authors.get(author, 0) + 1
    
    # Group by month for timeline
    timeline = {}
    # Track commits per month per author
    author_monthly_commits = {}
    # Track PRs per month
    prs_per_month = {}
    # Track who raised most PRs
    pr_authors = {}
    
    import re
    
    for commit in commits:
        date_str = commit.get("commit", {}).get("author", {}).get("date", "")
        author = commit.get("commit", {}).get("author", {}).get("name", "Unknown")
        message = commit.get("commit", {}).get("message", "")
        
        if date_str:
            date = datetime.fromisoformat(date_str.replace("Z", "+00:00"))
            month_key = date.strftime("%Y-%m")
            
            # Timeline data
            timeline[month_key] = timeline.get(month_key, 0) + 1
            
            # Author monthly commits
            if author not in author_monthly_commits:
                author_monthly_commits[author] = {}
            author_monthly_commits[author][month_key] = author_monthly_commits[author].get(month_key, 0) + 1
        
        # Check for PR mentions
        pr_match = re.search(r'#(\d+)', message) or re.search(r'Merge pull request #(\d+)', message)
        if pr_match:
            pr_number = pr_match.group(1)
            # Track PR by month
            if date_str:
                prs_per_month[month_key] = prs_per_month.get(month_key, 0) + 1
            # Track who raised it
            pr_authors[author] = pr_authors.get(author, 0) + 1
    
    # Get top contributors per month
    monthly_top_contributors = {}
    for month in timeline.keys():
        month_authors = {}
        for author, months in author_monthly_commits.items():
            if month in months:
                month_authors[author] = months[month]
        if month_authors:
            top_author = max(month_authors.items(), key=lambda x: x[1])
            monthly_top_contributors[month] = {"author": top_author[0], "commits": top_author[1]}
    
    return {
        "total": len(commits),
        "authors": [{"name": k, "commits": v} for k, v in sorted(authors.items(), key=lambda x: x[1], reverse=True)[:10]],
        "timeline": [{"month": k, "commits": v} for k, v in sorted(timeline.items())],
        "latest_commit": commits[0].get("commit", {}).get("message", "") if commits else "",
        # New analytics
        "commits_per_month": [{"month": k, "commits": v} for k, v in sorted(timeline.items())],
        "prs_per_month": [{"month": k, "prs": v} for k, v in sorted(prs_per_month.items())],
        "top_pr_contributors": [{"name": k, "prs": v} for k, v in sorted(pr_authors.items(), key=lambda x: x[1], reverse=True)[:10]],
        "monthly_top_contributors": monthly_top_contributors,
        "total_prs": sum(pr_authors.values())
    }

def analyze_prs(prs):
    """Analyze pull requests for advanced metrics"""
    from datetime import datetime, timedelta, timezone
    
    if not prs:
        return {
            "prs_last_3_months": 0,
            "pr_frequency": {},
            "total_additions": 0,
            "total_deletions": 0,
            "avg_time_to_merge": 0,
            "pr_size_distribution": {},
            "fastest_merge": None,
            "slowest_merge": None,
            "pr_details": []
        }
    
    # Calculate date 3 months ago (timezone-aware)
    three_months_ago = datetime.now(timezone.utc) - timedelta(days=90)
    
    # Metrics tracking
    prs_by_month = {}
    prs_by_week = {}
    total_additions = 0
    total_deletions = 0
    merge_times = []
    size_small = 0  # < 100 lines
    size_medium = 0  # 100-500 lines
    size_large = 0  # > 500 lines
    pr_details = []
    
    for pr in prs:
        created_at = datetime.fromisoformat(pr['created_at'].replace('Z', '+00:00'))
        
        # Filter last 3 months
        if created_at < three_months_ago:
            continue
        
        # Track by month
        month_key = created_at.strftime("%Y-%m")
        prs_by_month[month_key] = prs_by_month.get(month_key, 0) + 1
        
        # Track by week (for frequency analysis)
        week_key = created_at.strftime("%Y-W%W")
        prs_by_week[week_key] = prs_by_week.get(week_key, 0) + 1
        
        # Lines added/deleted (available in PR object)
        additions = pr.get('additions', 0)
        deletions = pr.get('deletions', 0)
        total_additions += additions
        total_deletions += deletions
        
        # Size distribution
        total_lines = additions + deletions
        if total_lines < 100:
            size_small += 1
        elif total_lines < 500:
            size_medium += 1
        else:
            size_large += 1
        
        # Time to merge (only for merged PRs)
        merged_at = pr.get('merged_at')
        if merged_at:
            merged_date = datetime.fromisoformat(merged_at.replace('Z', '+00:00'))
            time_to_merge = (merged_date - created_at).total_seconds() / 3600  # hours
            merge_times.append({
                'pr_number': pr['number'],
                'title': pr['title'],
                'hours': time_to_merge,
                'days': time_to_merge / 24
            })
        
        # Store PR details for frontend
        pr_details.append({
            'number': pr['number'],
            'title': pr['title'],
            'state': pr['state'],
            'created_at': pr['created_at'],
            'merged_at': merged_at,
            'additions': additions,
            'deletions': deletions,
            'user': pr['user']['login'] if pr.get('user') else 'Unknown',
            'url': pr['html_url']
        })
    
    # Calculate average time to merge
    avg_time_to_merge = 0
    fastest_merge = None
    slowest_merge = None
    
    if merge_times:
        avg_time_to_merge = sum(mt['hours'] for mt in merge_times) / len(merge_times)
        fastest_merge = min(merge_times, key=lambda x: x['hours'])
        slowest_merge = max(merge_times, key=lambda x: x['hours'])
    
    # Calculate frequency (PRs per week average)
    weeks_with_prs = len(prs_by_week)
    avg_prs_per_week = len(prs) / max(weeks_with_prs, 1)
    
    return {
        "prs_last_3_months": len(prs),
        "pr_frequency": {
            "by_month": [{"month": k, "prs": v} for k, v in sorted(prs_by_month.items())],
            "by_week": [{"week": k, "prs": v} for k, v in sorted(prs_by_week.items())],
            "avg_per_week": round(avg_prs_per_week, 2)
        },
        "total_additions": total_additions,
        "total_deletions": total_deletions,
        "net_change": total_additions - total_deletions,
        "avg_time_to_merge_hours": round(avg_time_to_merge, 2),
        "avg_time_to_merge_days": round(avg_time_to_merge / 24, 2),
        "pr_size_distribution": {
            "small": size_small,
            "medium": size_medium,
            "large": size_large
        },
        "fastest_merge": fastest_merge,
        "slowest_merge": slowest_merge,
        "pr_details": pr_details[:50]  # Return top 50 PRs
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

