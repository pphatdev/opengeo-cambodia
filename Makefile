# OpenGeo Cambodia — common commands. Run `make` (or `make help`) to list them.

COMPOSE ?= docker compose
SERVICE ?= api
IMAGE   ?= opengeo-cambodia
PORT    ?= 3000

.DEFAULT_GOAL := help
.PHONY: help install dev dev-api dev-web start build lint audit sitemap llms deploy \
        docker-build docker-run up down restart logs ps shell health clean

help: ## Show this help
	@awk 'BEGIN {FS = ":.*## "} /^[a-zA-Z_-]+:.*## / {printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)

# ---- Local development (Deno) ----

install: ## Install dependencies
	deno install

dev: ## Run API (:3000) and web app (:5173) with live reload
	deno task dev

dev-api: ## Run only the API with live reload
	deno task dev:api

dev-web: ## Run only the web app (Vite)
	deno task dev:web

start: ## Start the API server (no reload)
	deno task start

build: ## Copy assets, generate llms/sitemap and build the web app
	deno task build

lint: ## Type-check the API and the web app
	deno task lint

audit: ## Audit dependencies
	deno task audit

sitemap: ## Regenerate sitemap.xml
	deno task generate:sitemap

llms: ## Regenerate llms.txt and llms-full.txt
	deno task generate:llms

deploy: ## Build and deploy to Cloudflare Workers
	deno task deploy

# ---- Docker ----

docker-build: ## Build the Docker image
	docker build -t $(IMAGE):latest .

docker-run: ## Run the image once, without compose
	docker run --rm -p $(PORT):3000 $(IMAGE):latest

up: ## Build and start the container in the background (compose)
	$(COMPOSE) up -d --build

down: ## Stop and remove the container
	$(COMPOSE) down

restart: ## Restart the container
	$(COMPOSE) restart $(SERVICE)

logs: ## Follow container logs
	$(COMPOSE) logs -f $(SERVICE)

ps: ## Show container status
	$(COMPOSE) ps

shell: ## Open a shell in the running container
	$(COMPOSE) exec $(SERVICE) sh

health: ## Check the running app's /health endpoint
	curl -fsS http://localhost:$(PORT)/health && echo

clean: ## Remove build output
	rm -rf dist
