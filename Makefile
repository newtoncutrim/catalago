.PHONY: up down logs status backup ajuda
.DEFAULT_GOAL := ajuda

ajuda:
	@echo "make up | down | logs | status | backup"

.env:
	cp .env.example .env
	chmod 600 .env

up: .env
	@grep -Eq "^ADMIN_SENHA=.{8,}" .env || { echo "Edite o .env: DOMINIO e ADMIN_SENHA (8+ caracteres)"; exit 1; }
	@! grep -q "seudominio" .env || { echo "Edite o .env: troque o DOMINIO de exemplo"; exit 1; }
	docker compose up -d --build

down:
	docker compose down

logs:
	docker compose logs -f --tail=100

status:
	docker compose ps

backup:
	mkdir -p backups
	docker compose stop loja
	docker compose cp loja:/data backups/$$(date +%Y%m%d-%H%M%S); r=$$?; docker compose start loja; exit $$r
