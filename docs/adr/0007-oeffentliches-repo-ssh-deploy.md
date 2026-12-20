# Öffentliches Repo, Deploy per SSH mit Forced Command

Das Monorepo ist öffentlich. CodeQL und Secret Scanning mit Push Protection sind dann kostenlos, und die Actions-Minuten sind für CI und E2E unbegrenzt. Es gibt keinen self-hosted Runner auf dem Server mehr, weil Fork-PRs in einem öffentlichen Repo sonst Code auf dem Prod-Host ausführen könnten.

So wird deployt: Ein GitHub-hosted Runner verbindet sich im geschützten Environment `production` (nur `main` bzw. Release-Tags) per SSH mit dem Server. Der Schlüssel ist per Forced Command an `deploy.sh <version>` gebunden.

Weitere Absicherung:
- Workflows aus Forks laufen nur nach Freigabe
- Branch Protection auf `main`
- Inhalte (z. B. Quizfragen) und Secrets liegen nie im Repo

Verworfen:
- **Privates Repo:** CodeQL und Secret Scanning wären kostenpflichtig, das Minutenkontingent knapp.
- **Pull-basiertes Deployment:** schlechter nachvollziehbar.
