# CLAUDE.md

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:

```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.

---

## 프로젝트 컨텍스트

이 리포지토리는 홈 서버(Ubuntu) 운영을 위한 Docker Compose 기반 인프라입니다.

### 구성 서비스
- **Homarr** (7575) — 홈 대시보드
- **Portainer** (9000) — Docker 컨테이너 관리
- **Glances** (61208) — 시스템 모니터링
- **FileBrowser** (8080) — 웹 파일 탐색기
- **Vaultwarden** (8181, HTTPS) — 비밀번호 관리자
- **catalog-manager** (8090) — 카탈로그 교정 웹앱 (FastAPI)
- **Wetty** (3000, HTTPS) — 웹 터미널
- **Home Assistant** (8123) — IoT 통합 제어
- **Uptime Kuma** (3001) — 서비스 모니터링

### 주요 경로
- `docker-compose.yml` — 전체 서비스 정의
- `catalog_manager/` — 와이프 업무용 웹앱 (core/ 로직 + FastAPI web/)
- HTTPS 프록시 설정: `caddy/Caddyfile` (Caddy 자체 인증서)
- Immich 데이터: `/home/tak/immich-app/immich-data`

### 작업 규칙
- 서비스 추가 시 항상 `docker-compose.yml` 에 추가하고 volumes 섹션도 업데이트
- 새 서비스는 git pull 후 `docker compose up -d 서비스명` 으로 실행
- HTTPS가 필요한 서비스는 포트를 직접 열지 말고 `caddy/Caddyfile` 에 블록 추가 + caddy 의 ports 에 등록
