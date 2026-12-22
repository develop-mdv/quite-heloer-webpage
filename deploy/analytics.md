# Собственные счётчики Quiet Helper

Сайт не передаёт cookies, IP, UTM, URL страницы или персональные идентификаторы в журнал счётчиков. Nginx будет принимать три типа событий (просмотр страницы, клик стабильного и бета-установщика), записывая только дату и фиксированное имя события. IP временно используется Nginx в памяти для ограничения частоты, но не сохраняется в этом журнале. Обычные журналы сервера не изменяются. Хранение журналов — 30 ежедневных ротаций. Никаких внешних скриптов, скрытой телеметрии приложения, базы данных или дополнительных подписок. Данные не доступны из публичного веб-интерфейса.

## На существующем VPS (один раз)

После слияния PR в main, обновите локальный checkout репозитория сайта. **Рекомендуемый вариант — одна команда** в его корне:

```bash
sudo python3 deploy/install-analytics.py
```

Скрипт находит только один точный HTTPS-блок quiet-helper.ru с известным root, резервирует исходный файл конфигурации, ставит отдельные файлы, валидирует Nginx и откатывается при ошибке. Если конфигурация нестандартна или файлы уже изменены вручную, скрипт отказывается от записи. После успеха переходите к проверке HTTP ниже; ручной способ нужен только если автонастройка отказалась.

### Ручная настройка (при необходимости)

Выполните в корне репозитория:

```bash
sudo install -d -o www-data -g adm -m 0750 /var/log/quiet-helper-counts
sudo install -m 0644 deploy/analytics.http.conf /etc/nginx/conf.d/qh-analytics.conf
sudo install -m 0644 deploy/analytics.server.conf /etc/nginx/snippets/qh-analytics.conf
sudo install -m 0644 deploy/analytics.logrotate /etc/logrotate.d/qh-analytics
sudo install -m 0755 deploy/analytics-report.py /usr/local/bin/qh-analytics
```

В существующий HTTPS server block quiet-helper.ru (не HTTP перенаправление) в /etc/nginx/sites-available/quiet-helper добавьте ровно один раз:

```nginx
include /etc/nginx/snippets/qh-analytics.conf;
```

Не заменяйте существующий файл конфигурации Nginx: в нём уже работают сертификат и Cloud API. Убедитесь что нет конфликта маршрутов, затем:

```bash
sudo nginx -t && sudo systemctl reload nginx
# GET должен вернуть 405 и НЕ учитываться:
curl -s -o /dev/null -w '%{http_code}\n' https://quiet-helper.ru/__qh_metrics/page
# Пока сайт не отправляет события, один тестовый POST должен вернуть 204:
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://quiet-helper.ru/__qh_metrics/page
sudo qh-analytics --days 1 --local-only
```

Тестовый POST добавляет один просмотр к отчёту. На production VPS endpoint уже проверен 22.12.2026 (GET 405, POST 204); production workflow теперь включает собственный счётчик по умолчанию. При переносе на новый сервер сначала подготовьте endpoint. Для временного отключения в GitHub репозитории сайта -> Settings -> Secrets and variables -> Actions -> Variables задайте `NEXT_PUBLIC_FIRST_PARTY_COUNTS=false` и запустите workflow Quiet Helper production на main. Для повторного включения задайте `true` или удалите переменную. Скачивания не зависят от счётчика. Никакие ключи не нужны. Проверьте раздел политики /privacy/.

## Отчёт

```bash
sudo qh-analytics --days 7
sudo qh-analytics --days 30 --local-only
```

- site.events.page — число запросов событий просмотров страницы; не уникальные визиты.
- site.events.stable/beta — число кликов по кнопкам скачивания со страницы; отдельно стабильная и пилотная версии. Блокировщик, отключённый JS, закрытие страницы или сбои могут привести к недоучёту, боты/повторы — к переучёту.
- github.installers — download_count каждого EXE в публичных GitHub releases (с сайта, GitHub, прямых ссылок и других источников вместе). GitHub API может вернуть ошибку; вывод покажет githubError, а не 0.
- Реальные скачивания не означают уникальных клиентов или успешные установки. Для достоверного первого запуска нужен отдельный, явно добровольный сигнал приложения; здесь он не создаётся.

Документация GitHub API: https://docs.github.com/en/rest/releases/assets
