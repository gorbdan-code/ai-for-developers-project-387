# Календарь звонков (продолжение)

[![hexlet-check](https://github.com/gorbdan-code/ai-for-developers-project-387/actions/workflows/hexlet-check.yml/badge.svg)](https://github.com/gorbdan-code/ai-for-developers-project-387/actions)

## Приложение

- Работающий адрес: https://call-calendar-x5op.onrender.com. Сервис на бесплатном тарифе Render засыпает примерно через 15 минут без запросов, поэтому первый запрос может идти до минуты; хранилище в памяти, данные при этом теряются.
- Локальный запуск: `./bin/dev up`, после чего фронтенд открыт на http://localhost:5173, а health бэкенда — на http://localhost:3000/api/health. Подробности — в разделах «Установка» и «Использование».

## Происхождение

Приложение перенесено из проекта «Календарь звонков» — репозиторий [ai-for-developers-project-386](https://github.com/gorbdan-code/ai-for-developers-project-386) — вместе с Dockerfile, тестами, линтерами, воркфлоу, `AGENTS.md` и настройками скиллов в `docs/agents/`. Тикеты и спеки ведутся в Issues этого репозитория.

Исходные артефакты первого проекта:

- Спецификация приложения: https://github.com/gorbdan-code/ai-for-developers-project-386/issues/19.
- Решения: `docs/adr/0001-derived-slots.md`, `docs/adr/0002-single-process-api-and-static.md` — перенесены вместе с приложением.
- Словарь терминов: `GLOSSARY.md`.
- История релизов первого проекта: `CHANGELOG.md`.

## Сценарий

Владелец календаря один и задан заранее. Его расписание фиксировано: все дни с 09:00 до 18:00 по московскому времени (Europe/Moscow).

1. Владелец создаёт тип встречи: название, описание и длительность. Минимальная длительность — 15 минут.
2. Гость без регистрации открывает список типов встреч и выбирает нужный тип.
3. Гость видит календарь на ближайшие 14 дней и выбирает день.
4. Гость выбирает свободный слот. Слот длится столько, сколько выбранный тип встречи, а начинается в 00, 15, 30 или 45 минут часа: на 09:15 записаться можно, на 09:11 нельзя.
5. Гость подтверждает запись: указывает имя и email.
6. Слот становится занятым. Записаться на это время повторно нельзя, даже через другой тип встречи; следующая встреча может начинаться в момент окончания предыдущей.
7. Владелец открывает список предстоящих встреч и видит новую запись: имя и email гостя, тип встречи, дату и время.

## Стек

- TypeScript, монорепозиторий на pnpm workspaces: пакеты `packages/backend` и `packages/frontend`.
- Бэкенд: Hono 5 + zod 4; контракт API описан на TypeSpec (`packages/backend/contract/main.tsp`).
- Фронтенд: Vite 8 + React 19 + React Router 8 + Mantine 9; клиентский SDK генерируется из OpenAPI через `@hey-api/openapi-ts`.
- Тесты: Vitest 5 и Testing Library, браузерный сценарий — Playwright; проверки: oxlint, oxfmt, `tsc --noEmit` со `strict`.
- Вся разработка идёт в Docker-контейнерах: dev-образ на Node 24 с mise, pnpm, hk и git; версии зафиксированы в `mise.toml` и образе.
- Git-хуки: hk и commitlint (Conventional Commits).
- Хранилище — заглушка в памяти; база данных на этом шаге не используется.

## Установка

Нужны только:

- Docker с Docker Compose (Docker Desktop);
- git;
- редактор; для подсказок типов можно открыть проект в VS Code или Cursor через Dev Containers (необязательно).

Node, pnpm, mise и hk на хосте ставить не нужно — они уже внутри контейнера.

```bash
git clone https://github.com/gorbdan-code/ai-for-developers-project-387.git
cd ai-for-developers-project-387
./bin/dev up
```

`./bin/dev up` собирает dev-образ, устанавливает зависимости из lock-файла в volume контейнера и запускает сервисы с ожиданием healthcheck. Зависимости живут в volume контейнера и на хосте не появляются; пока сервисы запущены, Docker создаёт на хосте пустые каталоги-точки монтирования `node_modules`, которые обёртка удаляет после остановки сервисов.

При желании можно установить git-хуки: `./bin/install-hooks`. Хуки работают в обычном клоне (не в linked worktree) и требуют, чтобы зависимости уже стояли в volume, — сначала выполните `./bin/dev up` или `./bin/dev install`.

## Использование

После `./bin/dev up` сервисы доступны на хосте:

- фронтенд — http://localhost:5173 (запросы к `/api` dev-сервер проксирует на бэкенд);
- health бэкенда — http://localhost:3000/api/health, ответ `{"status":"ok"}`.

Основные команды на хосте:

```bash
./bin/dev up      # собрать образ, установить зависимости, запустить сервисы
./bin/dev check   # все проверки: gate сгенерированного кода, линтер, формат, типы, тесты, сборка фронтенда, браузерный сценарий
./bin/dev fix     # безопасные автофиксы линтера и форматтера
./bin/dev gen     # перегенерировать packages/backend/openapi.json, packages/backend/src/generated/** и packages/frontend/src/api/generated/**
./bin/dev down    # остановить сервисы
./bin/dev ps      # состояние сервисов
./bin/dev logs    # логи сервисов
./bin/dev shell   # shell в контейнере (по умолчанию dev)
./bin/dev help    # все подкоманды, включая exec, run и install
```

Изменение считается готовым, когда команда `./bin/dev check` завершилась с кодом 0. Git-хуки дублируют часть проверок перед коммитом и push: pre-commit запускает линтер и форматтер на staged-файлах, commit-msg проверяет сообщение по Conventional Commits, pre-push запускает `./bin/dev check`.

## Агент в GitHub Actions

В репозитории работает агент OpenCode: он отвечает на команды в комментариях к issue и pull request и вносит изменения через ветку и PR.

Воркфлоу `opencode` (`.github/workflows/opencode.yml`):

- События: `issue_comment` и `pull_request_review_comment`, только `types: [created]`. Правка комментария агента новый запуск не вызывает.
- Команды вызова: `/oc` и `/opencode` в начале комментария или после пробела. Других команд нет.
- Кто может вызвать: участник с ролью `OWNER`, `COLLABORATOR` или `MEMBER` в этом репозитории; комментарии ботов игнорируются. Условие проверяется до шага с секретами, поэтому комментарий постороннего и PR из fork агента не запускают.
- Модель: `minimax/MiniMax-M4`, ключ — секрет `MINIMAX_API_KEY`.
- CLI: OpenCode 2.6.6, версия закреплена; запуск — `opencode run --standalone --auto --archived --model minimax/MiniMax-M4`.
- Скиллы первого проекта на раннере ставятся заново в `~/.agents/skills`: на чистом раннере их нет. Источник — `mattpocock/skills`, версия CLI скиллов и коммит источника закреплены. Скиллы `to-spec`, `to-tickets` и `implement-spec` скрыты из списка модели, поэтому агент загружает их по имени, когда комментарий называет скилл. Настройки трекера — в `docs/agents/`.
- Права задания: `contents: read`, `issues: write`, `pull-requests: write`. Комментарии и issue агент публикует токеном задания `GITHUB_TOKEN`, ветку и PR — fine-grained токеном из секрета `AGENT_GITHUB_TOKEN`; поэтому на PR агента запускаются CI и авторевью.
- Правила: файловым инструментам запрещено выходить за репозиторий (`external_directory` в [opencode.json](opencode.json), разрешён только каталог скиллов), а вопросы на раннере запрещены — отвечать на них некому.
- Тайм-аут задания — 15 минут, шаг агента — 10 минут; `concurrency` по номеру issue или PR не даёт двум запускам менять одну задачу одновременно.
- Результат: ответ агента — комментарием в том же issue или PR, изменения кода — веткой и PR, прогон и логи — в [Actions](https://github.com/gorbdan-code/ai-for-developers-project-387/actions).

Остальные воркфлоу с агентом:

| Воркфлоу                 | Событие                                                         | Назначение                                                                     |
| ------------------------ | --------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `opencode-review.yml`    | `pull_request`: opened, synchronize, reopened, ready_for_review | Независимое ревью PR: агент только читает, комментарий публикует отдельный шаг |
| `audit-dependencies.yml` | Расписание и `workflow_dispatch`                                | OSV-Scanner проверяет lockfile, агент разбирает отчёт и ведёт issue            |
| `audit-todo.yml`         | Расписание и `workflow_dispatch`                                | Аудит маркеров TODO, FIXME и HACK, агент ведёт issue                           |

Отличия от примера курса:

- CLI агента ставится через `jdx/mise-action` (`opencode@2.6.6`), а не командой `npm install --global @opencode/cli@2.5.1`. Node 24 через `actions/setup-node` нужен только для установки скиллов.
- Ключ модели лежит в секрете `MINIMAX_API_KEY`, а не `OPENCODE_API_KEY`: имя секрета зависит от провайдера в поле `model`.

## API

Базовый путь — `/api`. Источник истины — контракт на TypeSpec (`packages/backend/contract/main.tsp`); `packages/backend/openapi.json`, zod-схемы бэкенда и клиентский SDK фронтенда генерируются из него и вручную не редактируются.

Время и форматы: расписание, сетка слотов, окно записи и «сейчас» считаются в Europe/Moscow, смещение на проводе всегда `+03:00`. Дата — `YYYY-MM-DD`, начало слота — `YYYY-MM-DDTHH:mm:00+03:00`, идентификаторы — UUID v4 в нижнем регистре.

### Гость

| Метод  | Путь                 | Тело запроса                                         | Ответ                                                                                          |
| ------ | -------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `GET`  | `/api/meeting-types` | —                                                    | `200`, типы встреч в порядке создания: `id`, `name`, `description`, `durationMinutes`          |
| `GET`  | `/api/days`          | —                                                    | `200`, 14 календарных дней начиная с сегодняшнего по Москве, по возрастанию                    |
| `POST` | `/api/slots`         | `{ meetingTypeId, date }`                            | `200`, начала свободных слотов для этого типа встречи на выбранный день, по возрастанию; `400` |
| `POST` | `/api/meetings`      | `{ meetingTypeId, startsAt, guestName, guestEmail }` | `200`, созданная встреча: `id`, `meetingType`, `startsAt`, `guestName`, `guestEmail`; `400`    |

### Владелец

| Метод  | Путь                       | Тело запроса                             | Ответ                                                |
| ------ | -------------------------- | ---------------------------------------- | ---------------------------------------------------- |
| `POST` | `/api/owner/meeting-types` | `{ name, description, durationMinutes }` | `200`, созданный тип встречи; `400`                  |
| `GET`  | `/api/owner/meetings`      | —                                        | `200`, предстоящие встречи по возрастанию `startsAt` |

Операции владельца не аутентифицированы: владелец один и задан заранее, поэтому любой, кто знает адрес, может создать тип встречи и прочитать предстоящие встречи с именами и email гостей. Аутентификация в сценарий не входит; контракт меняется, когда она появится.

### Служебный маршрут

`GET /api/health` — `200` `{"status":"ok"}`, проверка живости; её использует healthcheck Render.

### Ограничения полей

- `durationMinutes` — от 15 до 540 минут, кратно 15; пара `name` + `durationMinutes` уникальна.
- `name` типа встречи и `guestName` — от 1 до 100 символов без пробелов по краям; `description` — от 1 до 1000; `guestEmail` — до 254 символов.

### Ошибки

Бизнес-ошибки возвращаются со статусом `400` и телом `ApiError`: `code`, `message` (русский текст для пользователя, нестабилен) и `details` (только при `validation_error` — список нарушений схемы). Неизвестный маршрут или метод под `/api` — `404` с кодом `not_found`, непредвиденный сбой — `5xx` с кодом `internal_error`; тело то же.

Коды ошибок: `validation_error`, `meeting_type_not_found`, `meeting_type_already_exists`, `slot_not_on_grid`, `slot_outside_schedule`, `slot_in_past`, `slot_outside_window`, `slot_taken`, `not_found`, `internal_error`. Список закрыт: других кодов бэкенд не возвращает.

## Деплой, MCP и хранение данных

Приложение задеплоено на Render: https://call-calendar-x5op.onrender.com. Это web-сервис `call-calendar` на бесплатном тарифе (регион Frankfurt), собирается из ветки `main` репозитория первого проекта — `ai-for-developers-project-386`; в этом репозитории сервис не переподключался. Render собирает образ по `Dockerfile` из корня репозитория; процесс слушает порт из `PORT` и отдаёт из одного процесса и API, и собранный фронтенд. Healthcheck сервиса — `/api/health`, ответ `{"status":"ok"}`.

Автодеплой в настройках сервиса включён, но push в `main` его не запускает: текущая сборка запущена вручную через MCP-сервер Render. Вероятная причина — неподключённое GitHub-приложение Render для репозитория (не проверено). Пока это так, после push в `main` деплой нужно запускать вручную.

MCP-сервер Render подключается проектной конфигурацией [opencode.json](opencode.json) в корне репозитория. В ней важны поля `mcp.servers.render`:

```json
{
  "type": "remote",
  "url": "https://mcp.render.com/mcp",
  "oauth": false,
  "headers": {
    "Authorization": "Bearer {file:~/.secrets/render-api-key}"
  }
}
```

Вход через OAuth в OpenCode не работает: сервер авторизации Render не поддерживает динамическую регистрацию клиентов и Client ID Metadata Document, поэтому OpenCode отвечает `Incompatible auth server: does not support dynamic client registration`. Вместо OAuth конфигурация передаёт API-ключ Render из файла вне репозитория.

Порядок подключения:

1. Создайте API-ключ в Render: Dashboard → Account Settings → API Keys (см. [документацию MCP-сервера Render](https://render.com/docs/mcp-server), раздел Setup).
2. Сохраните ключ в файл `~/.secrets/render-api-key` вне репозитория с правами 600:

   ```bash
   mkdir -p ~/.secrets
   chmod 700 ~/.secrets
   read -rsp 'Render API key: ' RENDER_API_KEY && printf '%s' "$RENDER_API_KEY" > ~/.secrets/render-api-key
   chmod 600 ~/.secrets/render-api-key
   unset RENDER_API_KEY
   ```

3. Запустите OpenCode в корне репозитория: он читает `opencode.json` и подставляет содержимое файла в заголовок `Authorization`. Значение ключа в репозиторий не попадает.
4. Проверьте подключение командой `opencode mcp list`: сервер `render` должен быть в списке подключённых.

Remote MCP и подстановка значения из файла описаны в [документации OpenCode по MCP-серверам](https://opencode.ai/docs/mcp-servers/) (разделы Remote и Variables). Не коммитьте ключ, токены и идентификаторы сессий.

Хранилище данных — в памяти и при старте пустое: ни типов встреч, ни встреч нет, демо-данные не предзаполняются. Данные теряются при перезапуске сервиса и после того, как бесплатный сервис Render засыпает примерно через 15 минут без запросов. Для проверки сценария по публичной ссылке создайте тип встречи и запись в одном сеансе.

---

<details>
<summary>Автоматические тесты Хекслета</summary>

Тесты запускаются на каждый коммит. За запуск отвечает файл `.github/workflows/hexlet-check.yml` — не удаляйте и не переименовывайте ни его, ни репозиторий.

</details>

## О Хекслете

[Хекслет](https://ru.hexlet.io/) — школа программирования: авторские программы обучения с практикой, поддержкой наставников и реальными проектами, которые остаются в резюме. Этот репозиторий — один из таких проектов.
