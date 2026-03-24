# Checkers

Browser-based checkers game with:

- Player vs Player, Player vs Computer, and Computer vs Computer modes
- Multiple board themes
- Adjustable board grid size (4x4 to 20x20)
- Adjustable display width

## Project Structure

- `index.html` - HTML markup only
- `styles.css` - all styling (no inline CSS)
- `script.js` - all game logic (no inline JavaScript)

## Run Locally

Open `index.html` directly in your browser.

## GitHub Pages Deployment

This repository includes a GitHub Actions workflow at:

- `.github/workflows/deploy-pages.yml`

### One-time GitHub setup

1. Push this project to a GitHub repository.
2. In the repository, go to **Settings > Pages**.
3. Under **Build and deployment**, set **Source** to **GitHub Actions**.

### Deploy

Any push to the `main` branch triggers the deployment workflow.

After the first successful workflow run, your site will be available at:

- `https://<your-username>.github.io/<your-repo-name>/`
