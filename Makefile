COMPOSE := docker compose

.PHONY: help build build-d up down down-v restart logs logs-backend logs-frontend
.PHONY: migrate makemigrations createsuperuser shell bash-backend bash-frontend
.PHONY: lint lint-backend lint-frontend lint-fix format check test coverage
.PHONY: up-mobile logs-mobile mobile-install mobile mobile-check apk apk-mirror

# ========================================
# DOCKER COMMANDS
# ========================================

build:
	$(COMPOSE) up --build

build-d:
	$(COMPOSE) up --build -d

up:
	$(COMPOSE) up -d

down:
	$(COMPOSE) down

down-v:
	$(COMPOSE) down -v

restart: down up

logs:
	$(COMPOSE) logs -f

logs-backend:
	$(COMPOSE) logs -f backend

logs-frontend:
	$(COMPOSE) logs -f frontend

# ========================================
# DJANGO COMMANDS
# ========================================

migrate:
	$(COMPOSE) exec backend python manage.py migrate

makemigrations:
	$(COMPOSE) exec backend python manage.py makemigrations

createsuperuser:
	$(COMPOSE) exec backend python manage.py createsuperuser

shell:
	$(COMPOSE) exec backend python manage.py shell

bash-backend:
	$(COMPOSE) exec backend /bin/bash

bash-frontend:
	$(COMPOSE) exec frontend /bin/sh

# ========================================
# LINTING & CODE QUALITY
# ========================================

lint: lint-backend lint-frontend

lint-backend:
	@echo "Checking backend..."
	$(COMPOSE) exec backend ruff check .
	$(COMPOSE) exec backend ruff format --check .
	$(COMPOSE) exec backend mypy .

lint-frontend:
	@echo "Checking frontend..."
	$(COMPOSE) exec frontend npm run lint
	$(COMPOSE) exec frontend npx tsc --noEmit
	-$(COMPOSE) exec frontend npx --yes knip || echo "Knip issues ignored"

lint-fix:
	@echo "Fixing errors..."
	$(COMPOSE) exec backend ruff check --fix .
	$(COMPOSE) exec backend ruff format .
	$(COMPOSE) exec frontend npm run lint -- --fix

# ========================================
# FORMATTING
# ========================================

format: format-backend format-frontend

format-backend:
	@echo "Formatting backend..."
	$(COMPOSE) exec backend ruff check --fix .
	$(COMPOSE) exec backend ruff format .

format-frontend:
	@echo "Formatting frontend..."
	$(COMPOSE) exec frontend npx prettier --write "src/**/*.{ts,tsx,css}"

# ========================================
# TESTING
# ========================================

test: test-backend test-frontend

test-backend:
	@echo "Running backend tests..."
	$(COMPOSE) exec backend python manage.py test

test-frontend:
	@echo "Running frontend tests..."
	$(COMPOSE) exec frontend npm run test

# ========================================
# COVERAGE
# ========================================

coverage: coverage-backend

coverage-backend:
	@echo "Backend coverage..."
	$(COMPOSE) exec backend coverage run manage.py test
	$(COMPOSE) exec backend coverage report
	$(COMPOSE) exec backend coverage html


# Expo development and local Android beta

up-mobile:
	$(COMPOSE) up -d --build mobile

logs-mobile:
	$(COMPOSE) logs -f mobile

mobile-install:
	npm --prefix mobile ci --no-audit --no-fund

mobile:
	npm --prefix mobile start

mobile-check:
	npm --prefix mobile run doctor
	npm --prefix mobile run typecheck
	npm --prefix mobile test

ifeq ($(OS),Windows_NT)
apk-mirror: APK_BUILD_ARGS = -Mirror
else
apk-mirror: APK_BUILD_ARGS = --init-script ../../scripts/gradle-maven-mirror.init.gradle --refresh-dependencies --no-daemon -Dorg.gradle.internal.http.connectionTimeout=120000 -Dorg.gradle.internal.http.socketTimeout=180000
endif

apk apk-mirror:
	cd mobile && npx --no-install expo prebuild --platform android --no-install
ifeq ($(OS),Windows_NT)
	powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/build-android.ps1 $(APK_BUILD_ARGS)
else
	cd mobile/android && ./gradlew :app:assembleRelease $(APK_BUILD_ARGS)
	mkdir -p dist/apk
	cp mobile/android/app/build/outputs/apk/release/app-release.apk dist/apk/MyPlaces.apk
	@echo "APK: dist/apk/MyPlaces.apk"
endif

# ========================================
# HEALTH CHECK
# ========================================

check:
	@echo "Health check..."
	$(COMPOSE) ps
	@echo "\nContainer stats:"
	docker stats --no-stream

# ========================================
# HELP (default)
# ========================================

help:
	@echo "Available commands:"
	@echo ""
	@echo "DOCKER:"
	@echo "  build            Build and run containers (with logs)"
	@echo "  build-d          Build and run containers in background"
	@echo "  up               Run containers including Expo Metro in background"
	@echo "  down             Stop containers"
	@echo "  down-v           Stop containers and remove volumes"
	@echo "  restart          Restart containers"
	@echo "  logs             Show all container logs"
	@echo "  logs-backend     Show backend logs"
	@echo "  logs-frontend    Show frontend logs"
	@echo ""
	@echo "DJANGO:"
	@echo "  migrate          Apply migrations"
	@echo "  makemigrations   Create new migrations"
	@echo "  createsuperuser  Create superuser"
	@echo "  shell            Open Django shell"
	@echo "  bash-backend     Enter backend container"
	@echo "  bash-frontend    Enter frontend container"
	@echo ""
	@echo "LINTING:"
	@echo "  lint             Run all linters"
	@echo "  lint-backend     Check backend (ruff, mypy)"
	@echo "  lint-frontend    Check frontend (ESLint, TypeScript, Knip)"
	@echo "  lint-fix         Auto-fix errors"
	@echo ""
	@echo "FORMATTING:"
	@echo "  format           Format all code"
	@echo "  format-backend   Format backend (ruff)"
	@echo "  format-frontend  Format frontend (Prettier)"
	@echo ""
	@echo "TESTING:"
	@echo "  test             Run all tests"
	@echo "  test-backend     Run Django tests"
	@echo "  test-frontend    Run frontend tests"
	@echo ""
	@echo "MOBILE:"
	@echo "  mobile-install   Install mobile dependencies"
	@echo "  mobile           Start Expo Metro on port 8071"
	@echo "  up-mobile        Build and start only Expo Metro in Docker"
	@echo "  logs-mobile      Show the Expo Metro logs in Docker"
	@echo "  mobile-check     Check Expo dependencies, TypeScript and SQLite tests"
	@echo "  apk              Build a local Android beta APK"
	@echo "  apk-mirror       Build the APK using Aliyun for Gradle Maven dependencies"
	@echo ""
	@echo "COVERAGE:"
	@echo "  coverage         Run test coverage"
	@echo "  coverage-backend Django coverage"
	@echo ""
	@echo "HEALTH:"
	@echo "  check            Check project health"

.DEFAULT_GOAL := help
