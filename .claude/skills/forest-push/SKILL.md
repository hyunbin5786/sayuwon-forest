---
name: forest-push
description: 산림생태복원팀 시스템에서 「푸시」 · 「메인에 푸시」 · 「바로 메인에 푸시」 를 받았을 때의 순서. 배포 사이트(main)에 올리기 전에 반드시 읽는다. 내 저장만 골라 옮기는 법.
---

# 「푸시」 — 이 세션이 만든 저장만 메인에

자료(DB)는 가지 않는다. 내 저장은 이 대화에서 내가 `git commit` 한 것으로 안다. 확실하지 않으면 올리지 않고 묻는다.

1. `git status -sb`. 저장하지 않았거나 test 에 올리지 않은 내 수정이 있으면 먼저 test 에 올려 확인한다. 「바로 메인에 푸시」 가 아니면 사람이 테스트 사이트에서 본 뒤에 이어 간다.
2. `git fetch` → `git log --oneline origin/main..origin/test` 로 내 것과 남의 것을 가른다.
3. 내 저장에 `worker.js` 가 있으면 **배포 서버 먼저**: 큰 대화가 저장소 폴더에서 `tools\deploy.ps1 -Prod` → 「됐습니다」. 이 도구는 파일 전체를 올리므로, **남의 서버 수정이 아직 메인에 안 간 채 섞여 있으면 멈추고** 어느 기능이 먼저 가야 하는지 알린다.
4. **남은 것이 모두 내 것이면**: README 의 내 줄을 `메인까지` 로 고쳐 test 에 올리고 `git push origin origin/test:main`. 브랜치를 바꾸지 않는다(`git checkout main` 금지).
5. **남의 것이 섞여 있으면** 내 것만 옮긴다:
   1. `git worktree add --detach <저장소 밖 임시 폴더> origin/main`
   2. 그 폴더에서 `git cherry-pick <내 저장들 · 오래된 것부터>`. `?v=` 가 겹치면 메인 쪽 값을 받고 `tools\bump.ps1` 을 다시(HTML 파일을 통째로 받지 말고 내가 바꾼 줄은 살린다). 문서는 내 줄만. `docs/코드-지도.md` 가 겹치면 아무 쪽이나 받고 `tools\map.ps1` 을 다시.
   3. 다른 코드가 겹치면 **멈춘다**. 「이 기능은 ○○ 가 먼저 메인에 가야 합니다」 라고 알리고, 남의 것을 함께 올려 풀지 않는다.
   4. `git diff origin/main --stat` 으로 남의 것이 없는지, `git diff origin/test -- <내 파일들>` 로 빠진 것이 없는지 본다. 가짜 DB 로 다시 띄워 본다. README 의 내 줄은 `메인까지`.
   5. `git push origin HEAD:main` → `git worktree remove <임시 폴더>`
   6. test 로 돌아와 `git fetch` → `git merge origin/main`(`?v=` 는 test 쪽 · 다시 bump, 문서는 양쪽 줄) → 내 줄을 `메인까지` 로 → test 에 올린다.
6. 거절되면 강제로 올리지 않고 2번부터 다시.
7. 배포 사이트에 새 `?v=` 와 내 수정이 보이는지 확인하고, **무엇이 갔고 무엇이 남았는지** 알린다. 큰 대화는 확인한 뒤 그 세션을 보관한다(`CLAUDE.md` 1절 6).
