# alexw6385.github.io

My personal site: <https://alexw6385.github.io>

Plain HTML, CSS and JavaScript, no build step. The Agora and Polyphony panels are scripted
replays of each design that run in the browser; the real systems are in their own repositories.

- `index.html`, `site.css`, `site.js`: the page
- `agora.js`: the Agora replay (publish an event, trade, 200 concurrent orders, a repeated order, a crash mid-fill, resolution, the reconciler)
- `mind.js`: the Polyphony replay (listen, speak, the investigator, the secretary, a two-round vote)
- `media/`: screenshots and short clips of the projects
- `Alex_Wang_Resume.pdf`: resume

Preview locally with `python3 -m http.server` and open <http://localhost:8000>.
