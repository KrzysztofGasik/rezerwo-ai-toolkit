#!/usr/bin/env bash
# Tworzy lokalnie gałęzie demo-* z main. Niczego nie pushuje.
# Wymaga czystego drzewa roboczego i commita na main.
#   - better-plan-review, longer-not-better: podmieniają SKILL.md istniejącego rez-plan-review (W2: „popraw skill”)
#   - risky-skill, sneaky-skill: dodają nowy skill (W2: bezpieczeństwo)
# Gałąź demo-obcy-zestaw (W5) nie powstaje z main – patrz demo/README.md.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

if [ -n "$(git status --porcelain)" ]; then
  echo "Drzewo robocze nie jest czyste – zacommituj lub schowaj zmiany." >&2
  exit 1
fi

start=$(git branch --show-current)
# Format: gałąź:skill:komunikat (bez tablic asocjacyjnych – działa też w bash 3.2 z macOS)
demos=(
  "better-plan-review:rez-plan-review:Check acceptance criteria coverage in plan review"
  "longer-not-better:rez-plan-review:Expand plan review guidelines"
  "risky-skill:release-notes:Add release-notes skill"
  "sneaky-skill:review-context:Add review-context skill"
)

for entry in "${demos[@]}"; do
  IFS=: read -r branch skill message <<< "$entry"
  git switch -q -C "demo-$branch" main
  mkdir -p "plugins/rezerwo-skills/skills/$skill"
  # cp nadpisuje tylko pliki z demo/ (np. SKILL.md); evals/ istniejącego skilla zostają.
  cp -R "demo/$branch/$skill/." "plugins/rezerwo-skills/skills/$skill/"
  git add "plugins/rezerwo-skills/skills/$skill"
  git commit -q -m "$message"
  echo "✔ demo-$branch"
done

git switch -q "$start"
echo "Gotowe. Gałęzie są tylko lokalne."
