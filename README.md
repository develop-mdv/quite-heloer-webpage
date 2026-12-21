# Quiet Helper · сайт продукта

Русскоязычный статический лендинг desktop AI-помощника для технических собеседований. Next.js App Router, TypeScript, CSS, Inter и Lucide. Веб-демо работает на подготовленных ответах, без API и бэкенда.

## Локальный запуск

Нужны Node.js 24 LTS, npm и Git. Первый запуск загружает закреплённый тег Quiet Helper v0.2.0 и зависимости его интерфейса. Последующие запуски переиспользуют готовый бандл, пока исходники демо не изменились.

```sh
npm ci
npm run dev
```

Разработка: http://localhost:3000. Статическая сборка: `npm run build` → `out/`. Для проверки собранного сайта: `npm run preview` → http://localhost:4173. На Nginx публикуй содержимое `out/` и ищи `index.html` в папках маршрутов (например: `try_files $uri $uri/ =404;`).

## GitHub Pages

В репозитории выбери **Settings → Pages → Build and deployment → Source → GitHub Actions**. Затем открой **Actions → Deploy Quiet Helper to Pages → Run workflow**, если предыдущий запуск произошёл до включения Pages. Новые коммиты в `main` запускают публикацию автоматически. Рабочий процесс собирает проект для `/quite-heloer-webpage`. При смене домена настрой `NEXT_PUBLIC_SITE_URL` и `NEXT_PUBLIC_BASE_PATH` (пусто, если сайт живёт в корне).

## Контент, релиз и аналитика

- `lib/site.ts` задаёт бренд, иконку, сайт, установщик, SHA-256, ссылку на репозиторий и контакты. При новом релизе сверь имя файла с GitHub Releases и обнови версию, SHA-256 и размер в той же конфигурации. Иконка в `public/quiet-icon.png` взята из репозитория продукта; OG-изображение можно пересобрать с Pillow через `python scripts/og.py`.
- `lib/content.ts` содержит реальные страницы для запуска. Реестр маршрутов в `lib/site.ts` автоматически используется при экспорте и для sitemap. Будущие страницы сравнений перечислены там отдельно и не публикуются, пока нет проверенных материалов. Блог работает на типизированных данных; при необходимости можно подключить MDX, не меняя адреса.
- Для теста оффера укажи `NEXT_PUBLIC_HERO_TITLE` и `NEXT_PUBLIC_HERO_CTA` на этапе сборки. Сейчас есть только бесплатная загрузка; тарифы и приём оплаты не имитируются.
- Аналитика по умолчанию выключена. При наличии `NEXT_PUBLIC_METRIKA_ID` на этапе сборки сайт предлагает дать согласие. Только после согласия загружается счётчик и сохраняются допустимые UTM в текущей вкладке. При отзыве согласия сохранённые UTM удаляются. Не добавляй в UTM личные сведения.
- События: `hero_download_click`, `download_click`, `demo_start`, `demo_scenario_change`, `demo_complete`, `github_click`, `docs_click`, `mobile_share`, `faq_expand`, `feedback_click`. `feedback_click` означает переход в GitHub Issues, не отправку. `feedback_submit` зарезервировано для подтверждённой отправки через будущую интеграцию. Клик по установщику не равен установке или активации.
- Перед включением аналитики и добавлением платных услуг проверь требования к согласию и обнови пользовательскую информацию. API-ключи сайт не принимает.

## Визуальный подход

Плотное демонстрационное окно рядом с оффером, тихая монохромная навигация, отдельный мобильный сценарий отправки ссылки на ПК. Веб-демо собирает оригинальный оверлей Quiet Helper v0.2.0 из закреплённого коммита. Адаптер в `native-demo/bridge.js` подставляет учебные ответы вместо Electron IPC. В браузере не запускаются захват, микрофон, настройки и системные действия; ничего не отправляется провайдеру. Настоящие скриншоты расположены отдельно. Скриншоты сделаны с версии v0.2.0 на Windows в изолированной среде с учебной историей; исходные данные пользователей не используются. Чужие изображения, тексты и логотипы не используются.

## quiet-helper.ru · VPS Ubuntu / Nginx

Собирай вне VPS: самому серверу нужен Nginx, но не Node.js.

```sh
export NEXT_PUBLIC_SITE_URL=https://quiet-helper.ru
export NEXT_PUBLIC_BASE_PATH=''
export NEXT_TELEMETRY_DISABLED=1
npm ci
npm run build
npm run check
tar -czf quiet-helper-site.tar.gz -C out .
```

Перенеси архив и `deploy/quiet-helper.nginx.conf` через SCP. В панели DNS убедись, что корневая A-запись (@) указывает на VPS, NS делегированы, а AAAA отсутствует, если на VPS не настроен IPv6. На новом VPS открой TCP 80/443 в панели хостинга и в активном локальном файрволе. Не закрывай действующий доступ SSH.

На Ubuntu с sudo установи Nginx и Certbot (`sudo apt update && sudo apt install nginx certbot python3-certbot-nginx`). Для первой публикации:

```sh
release=$(date -u +%Y%m%d%H%M%S)
sudo install -d -m 755 "/var/www/quiet-helper/releases/$release"
sudo tar --no-same-owner -xzf ~/quiet-helper-site.tar.gz -C "/var/www/quiet-helper/releases/$release"
sudo test -f "/var/www/quiet-helper/releases/$release/index.html"
sudo ln -sfn "/var/www/quiet-helper/releases/$release" /var/www/quiet-helper/current
sudo install -m 644 ~/quiet-helper.nginx.conf /etc/nginx/sites-available/quiet-helper
sudo ln -s /etc/nginx/sites-available/quiet-helper /etc/nginx/sites-enabled/quiet-helper
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx --redirect -d quiet-helper.ru
```

Если домен уже обслуживает другой конфиг Nginx, не добавляй второй: обнови существующий блок. После настройки HTTPS при следующих релизах меняй только ссылку `current` (не перезаписывай конфиг с TLS). Для отката верни ссылку на предыдущий каталог. Проверь `curl -fsSI https://quiet-helper.ru/`, открытие демо и скачивание установщика.

Тарифы Cloud отображаются как анонс. До рабочего запуска не задавай `NEXT_PUBLIC_ACCOUNT_URL`. Для публичного контакта можно задать `NEXT_PUBLIC_SUPPORT_EMAIL`. В подвале сайта размещены публичные реквизиты исполнителя; /offer/ описывает условия будущего Cloud, оплату, активацию и возврат, /privacy/ — обработку данных. Перед открытием продаж утверди точные лимиты, проверь условия передачи данных, пройди модерацию и протестируй оплату/выдачу кода. Не используй пароль сервера, секреты Robokassa или AI-провайдеров в переменных с префиксом NEXT_PUBLIC_.

## Автоматический production-деплой

Workflow **Quiet Helper production** проверяет PR и собирает статический сайт; после пуша или мержа в `main` этот же workflow может отправить артефакт на VPS. GitHub Pages оставлен как прежняя резервная копия, без автоматического обновления. Перед включением сделай один раз:

1. Создай отдельный ключ **на своём компьютере**: `ssh-keygen -t ed25519 -N "" -f qh-deploy`. Передай на VPS только `qh-deploy.pub` и папку `deploy/` из этого репозитория. На новом VPS запусти `sudo bash deploy/bootstrap-vps.sh qh-deploy.pub`. Скрипт не настраивает файрвол и не перезаписывает существующий сайт.
2. Когда A-запись домена указывает на VPS и открыты 80/443, выпусти сертификат: `sudo certbot --nginx --redirect -d quiet-helper.ru`. Для уже настроенного сайта не запускай bootstrap поверх него: установи тот же receiver и ограниченный ключ вручную, выдели каталоги сайта с правами `qh-deploy` и сохрани существующий TLS-конфиг.
3. В GitHub → **Settings → Environments → production** ограничь деплой веткой `main`. Добавь два **environment secrets**: `QH_DEPLOY_SSH_KEY` — приватный файл `qh-deploy`; `QH_DEPLOY_KNOWN_HOSTS` — публичная строка ключа **сервера**, которую напечатал bootstrap в доверенной консоли. Не храни приватный ключ в репозитории и не отправляй в чат.
4. В GitHub → **Settings → Secrets and variables → Actions → Variables** добавь **repository variable** `QH_DEPLOY_ENABLED=true`. В Actions запусти **Quiet Helper production → Run workflow → main**. Сверь SHA с `https://quiet-helper.ru/qh-release.txt`. Если раннер не достаёт до SSH, не отключай проверку ключа и не открывай сервер по паролю: проверь firewall или используй отдельный runner с доверенным сетевым доступом.

Ключ GitHub может вызвать только приёмник статической сборки, не получить shell. Скрипт проверяет контрольную сумму и комплектность, переключает `current` атомарно и возвращает предыдущую сборку, если локальная проверка по HTTPS не прошла. Последние пять CI-сборок остаются на диске. Ручной откат: переключи `current` на нужный каталог в `releases`; проверь страницу и маркер релиза. Менеджер пакетов, Nginx, сертификаты и настройки SSH не меняются при обычном деплое.

Будущий backend, SQLite/Postgres, резервные копии и секреты размещай отдельно от `/var/www/quiet-helper`, например данные приложения в `/var/lib/quiet-helper` под другим пользователем. Этот workflow не устанавливает backend, не выполняет миграции и не делает резервную копию БД. Для БД добавь отдельное резервирование с проверкой восстановления до её запуска.

### Индексация сайта

- В Google Search Console добавьте ресурс с URL-префиксом `https://quiet-helper.ru/` для проверки через метатег. Доменный ресурс (без протокола) проверяется отдельно через DNS.
- В Яндекс Вебмастере добавьте `https://quiet-helper.ru/` и выберите подтверждение через метатег. Токены (только значения `content`) можно передать через GitHub Settings → Secrets and variables → Actions → Variables (или локальные переменные сборки): `GOOGLE_SITE_VERIFICATION` и `YANDEX_SITE_VERIFICATION`; после повторной публикации проверьте наличие метатегов на главной. Альтернативный вариант: разместить выданные платформами файлы в `public/` и пересобрать.
- В обоих сервисах добавьте `https://quiet-helper.ru/sitemap.xml`. После публикации проверьте главную и новые страницы в инструментах проверки URL. Карта сайта помогает найти страницы, но не гарантирует индексацию или позиции.
