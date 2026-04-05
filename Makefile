dev:
	docker compose up --build --no-attach plantuml-server

build:
	docker compose build

up:
	docker compose up -d

down:
	docker compose down
