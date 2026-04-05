# PlantUML Visual Editor

A Docker-first visual WYSIWYG editor for PlantUML component diagrams. Users can build diagrams with drag and connect interactions, get live PlantUML generation with layout-preserving hints, preview rendered output, import/export diagrams, and save work to a Rust backend.

## Project Structure

```text
frontend/   React + TypeScript + React Flow + Zustand + Monaco Editor
backend/    Rust + Axum API + layout/generation/import/persistence services
shared/     Shared graph schema
docker/     Dockerfiles
docker-compose.yml
Makefile
README.md
```

## Features

- Visual diagram canvas with drag, connect, delete, zoom, pan, multi-select, and label editing
- Undo and redo with snapshot history
- Automatic PlantUML generation with direction enforcement, row grouping, hidden edges, and `together {}` blocks
- Live preview through a PlantUML server container
- Monaco-based code panel with copy support
- Import of basic `component` and arrow PlantUML syntax
- Export as PNG and PlantUML code
- Save, list, and load diagrams using JSON storage
- Optional real-time collaboration over WebSockets for a loaded diagram

## Start Locally

```bash
docker compose up --build --no-attach plantuml-server
```

Open http://localhost:3000.

## Makefile Shortcuts

```bash
make dev
make build
make up
make down
```

`plantuml-server` is started as usual, but its Jetty startup logs are intentionally not attached in the default local dev command because that image is very noisy on boot.

## Services

- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8080`
- PlantUML server: `http://localhost:8081`

## API

- `POST /generate`
- `POST /import`
- `POST /save`
- `GET /diagrams`
- `GET /diagram/{id}`
- `POST /render/svg`
- `POST /render/png`
- `GET /ws/{diagramId}`

## Layout Generation Notes

The backend converts editor coordinates to PlantUML layout hints using this flow:

1. Sort nodes by Y coordinate.
2. Group nodes into rows using a configurable Y threshold.
3. Sort each row by X coordinate.
4. Emit hidden edges between adjacent nodes to preserve ordering.
5. Emit `together {}` wrappers for grouped rows.
6. Enforce the global direction using `left to right direction` or `top to bottom direction`.

This avoids persisting raw coordinates in PlantUML while still producing renderings that stay close to the editor layout in external tools.
