# MyPlaces

Личный дневник посещённых мест с картой, чеками, позициями заказов и оценками блюд.

**Стек:** Python 3.12, Django REST Framework, SQLite, React 18, TypeScript, Vite, Leaflet / OpenStreetMap. В будущем планируются PostgreSQL, каталог «Мои места» и фотографии.

## Быстрый запуск

### Windows PowerShell

```powershell
Copy-Item .env.example .env
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
# Замените SECRET_KEY в backend/.env на случайный секрет
# Для Expo Go на телефоне укажи IPv4 ПК в EXPO_LAN_IP в корневом .env.
docker compose up -d --build
docker compose ps
```

### Linux Bash

```bash
cp .env.example .env
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
# Замените SECRET_KEY в backend/.env на случайный секрет
# Для Expo Go на телефоне укажи IPv4 ПК в EXPO_LAN_IP в корневом .env.
docker compose up -d --build
docker compose ps
```

| Приложение | Локальный адрес |
| --- | --- |
| Интерфейс | http://localhost:8074 |
| Django API | http://localhost:8072/api/ |
| Django Admin | http://localhost:8072/admin/ |
| Документация | http://localhost:8073 |
| Expo Metro | http://localhost:8071 |

Используются отдельные порты, совместимые с запуском MyFiles/MyInventory на том же ПК. Файл `frontend/.env`, если был создан ранее, необходимо привести к `VITE_API_URL=http://localhost:8072`. CORS для backend должен разрешать frontend на 8074.

## Мобильный клиент

В `mobile/` находится автономное приложение Expo / React Native с SQLite. Места, чеки и оценки хранятся на телефоне. Expo Metro запускается вместе с остальными сервисами. Для запуска только Expo используй `make up-mobile`. Для запуска Metro без Docker доступны `make mobile-install` и `make mobile`. Для локальной бета-сборки Android используй `make apk` или `make apk-mirror` через Aliyun. См. [запуск и проверку на телефоне](docs/mobile.md).

## Документация

Полное руководство находится в `docs/` и собирается через **MkDocs Material**. Docker поднимает статический сайт в отдельном контейнере Nginx:

```sh
docker compose up -d --build docs
```

Сборка с проверкой ссылок:

```sh
python -m pip install -r docs/requirements.txt
python -m mkdocs build --strict
```

[Главная](docs/index.md) · [Запуск](docs/getting-started.md) · [Руководство](docs/user-guide.md) · [Архитектура](docs/architecture.md) · [API](docs/api.md) · [Тесты](docs/testing.md) · [Jenkins](docs/jenkins.md) · [План](docs/roadmap.md)

## CI

В репозитории есть `Jenkinsfile` для **общего Jenkins-контроллера** MyInventory. Создаётся отдельный Multibranch Pipeline job `MyPlaces`, без нового Jenkins-сервера. Для запуска используется **тот же агент MyInventory** с Python 3.12 и Node.js 22, label `shared-ci`, один executor. Полная инструкция: [Единый Jenkins](docs/jenkins.md).

## Текущее состояние

В веб-клиенте есть авторизация, карта, каталог с категориями и избранным, чеки с количеством, ценами и оценками. Android-клиент ведёт места и чеки в локальной SQLite и показывает сохранённые точки на карте. Порядок развития интерфейса, резервного копирования и веб-API описан в [дорожной карте](docs/roadmap.md).

**Безопасность данных:** перед ручной работой с SQLite сделайте резервную копию. Не удаляйте `backend/db.sqlite3` и не используйте `docker compose down -v` как способ исправления ошибок запуска.

## Стандарт портов LifeOS

Формат портов хоста `80XY`: X — идентификатор проекта, Y — роль: `1` Mobile/Expo, `2` Backend/API, `3` документация, `4` Web frontend. MyPlaces: 8071 / 8072 / 8073 / 8074 соответственно. Внутренние порты Docker и БД не регулируются этим стандартом. Неиспользуемые порты резервируются.

При обновлении существующего проекта замените старые origins 8071 на 8074 в `backend/.env` (сохраните остальные разрешённые адреса). Пересоздайте контейнеры `docker compose up -d --build`, без удаления томов. Expo Go: новый адрес Metro 8071.
