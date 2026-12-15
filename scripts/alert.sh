#!/usr/bin/env bash
# 자동 작업이 실패하면 GitHub 이슈를 열어(이미 열려 있으면 댓글) 저장소 관리자에게 메일 알림이 가게 한다.
# 사용: scripts/alert.sh fail "제목" [내용 파일]   /   scripts/alert.sh ok "제목"
# 같은 제목의 이슈는 하나만 열고, 다시 정상이 되면 자동으로 닫는다. (GH_TOKEN, GITHUB_REPOSITORY, 실행 주소 필요)
set -u
mode="$1"; title="$2"; file="${3:-}"
repo="$GITHUB_REPOSITORY"; run="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID"
n=$(gh issue list -R "$repo" --label 자동알림 --state open --search "in:title \"$title\"" --json number,title -q ".[] | select(.title==\"⚠ $title\") | .number" | head -1)
if [ "$mode" = "fail" ]; then
  now=$(TZ=Asia/Seoul date '+%Y-%m-%d %H:%M')
  body="**${now}** 자동 작업이 실패했어요.

실행 기록: $run"
  if [ -n "$file" ] && [ -s "$file" ]; then body="$body

\`\`\`
$(tail -c 3000 "$file")
\`\`\`"; fi
  if [ -n "$n" ]; then gh issue comment "$n" -R "$repo" --body "$body"
  else
    gh label create 자동알림 -R "$repo" --color d73a4a --description "자동 작업 실패 알림" >/dev/null 2>&1 || true
    gh issue create -R "$repo" --title "⚠ $title" --label 자동알림 --body "$body

다시 정상으로 돌면 이 알림은 자동으로 닫혀요."
  fi
elif [ -n "$n" ]; then
  gh issue close "$n" -R "$repo" --comment "$(TZ=Asia/Seoul date '+%Y-%m-%d %H:%M') 다시 정상으로 돌아서 닫아요. ($run)"
fi
exit 0
