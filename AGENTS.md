## Agent skills

### Issue tracker

Issues and specs live in this repo's GitHub Issues, driven with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five triage roles; the label string equals the role name. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Проект «Календарь звонков»

Назначение, сценарий и стек — `README.md`, разделы «Сценарий» и «Стек». Правила сценария обязательны для реализации. Подробности установки и команд — там же; здесь только то, что нужно агенту сверх README.

### Рабочие команды

Всё выполняется в контейнере через обёртку с хоста; на хосте нет Node и pnpm (`README.md`, «Установка»).

- `./bin/dev up` — собрать образ, установить зависимости, запустить сервисы.
- `./bin/dev check` — обязательная заслонка: gate сгенерированного кода, линтер, формат, типы, тесты обоих пакетов, сборка фронтенда и браузерный сценарий. Изменение готово, когда код возврата 0.
- `./bin/dev fix` — безопасные автофиксы линтера и форматтера.
- `./bin/dev gen` — перегенерировать `packages/backend/openapi.json`, `packages/backend/src/generated/**` и `packages/frontend/src/api/generated/**`.
- `./bin/dev down` — остановить сервисы.
- Остальные подкоманды — `./bin/dev help`.

`./bin/install-hooks` и `./bin/dev hook` не работают в linked worktree; остальное, включая `check:generated`, работает.

### Правила

- Не редактировать вручную сгенерированные файлы `packages/backend/openapi.json`, `packages/backend/src/generated/**` и `packages/frontend/src/api/generated/**`: менять контракт или исходный код и запускать `./bin/dev gen`.
- Не отключать правила линтера, не подавлять ошибки и не ослаблять проверки (`oxlint`, `oxfmt`, `tsc`, тесты, gate сгенерированного кода), чтобы пройти `./bin/dev check`. Исправлять причину; для форматирования и безопасных автофиксов использовать `./bin/dev fix`.
- Коммиты — только Conventional Commits, сообщения на английском, как в текущей истории. Правило распространяется и на merge-коммиты: при слиянии задавать сообщение в Conventional-форме, например `chore: merge ticket NN ...`. Существующую историю не переписывать.
- Коммиты реализации ссылаются на тикет: в сообщении указывается номер тикета в виде `#NN`, например `feat(backend): slot rules and booking window (#21)`. Merge-коммит ветки тикета тоже несёт его номер.
- Не удалять и не переименовывать `.github/workflows/hexlet-check.yml` и сам репозиторий — это ломает автоматическую проверку Хекслета.
- Коммит и push — только по явной просьбе пользователя.

### Контракт API

- Источник истины — `packages/backend/contract/main.tsp`; `packages/backend/openapi.json`, `packages/backend/src/generated/**` и `packages/frontend/src/api/generated/**` — производные, вручную не редактируются.
- Фронтенд обращается к бэкенду только через сгенерированный SDK; ручные `fetch`/`axios` к `/api` не писать.

### Подводные камни тулчейна

- TypeScript закреплён на 6.0.3 намеренно: в `typescript@7` нет JS compiler API, и `@hey-api/openapi-ts` падает при старте (`Cannot read properties of undefined (reading 'AnyKeyword')`). `latest` на npm — уже 7.0.2, поэтому обновлять TypeScript нельзя, пока генератор не поддержит 7.x.
- `openapi-ts` вызывается без флага выбора клиента — иначе пустой вывод.
- В OpenAPI-документе должен быть `servers` — иначе сгенерированный клиент берёт базовый URL из имени файла спецификации.
- В tsconfig фронтенда нужен `DOM.Iterable` — иначе сгенерированный код не проходит проверку типов.

### Процесс и тесты

- Тикеты и спеки — в GitHub Issues этого репозитория (конвенции — `docs/agents/issue-tracker.md`); доказательства приёмки — `.scratch/<feature-slug>/acceptance.md`. Каталог `.scratch` в git не отслеживается.
- Тесты лежат рядом с кодом: бэкенд — через `app.request(...)` в процессе теста, фронтенд — рендером с моком SDK на границе модуля. Тесты не ходят в сеть и не поднимают dev-серверы. Исключение — браузерный сценарий гостевого потока в `e2e/`: он запускается внутри `./bin/dev check`, поднимает реальный бэкенд и статический сервер на свободных портах, ходит по HTTP на `127.0.0.1` и ответы API не подменяет.
