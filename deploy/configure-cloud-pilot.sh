#!/usr/bin/env bash
# Enter secrets on the VPS only. No Robokassa production credentials are accepted.
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo 'Run with sudo'; exit 1; }
action="${1:-configure}"
case "$action" in configure|enable|disable) ;; *) echo 'Usage: configure-cloud-pilot.sh configure|enable|disable'; exit 1;; esac
[[ -d /etc/quiet-helper-cloud-test ]] || { echo 'Install the test service first'; exit 1; }
confirmation=''
if [[ $# -gt 1 ]]; then
    [[ "$action" == enable && $# -eq 3 && "$2" == --confirm && "$3" == ENABLE ]] || { echo 'Usage: configure-cloud-pilot.sh configure|enable [--confirm ENABLE]|disable'; exit 1; }
    confirmation="$3"
fi
umask 077
python3 - "$action" "$confirmation" <<'PY'
import os, json, getpass, tempfile, sys, grp
action=sys.argv[1]
explicit_confirmation=sys.argv[2]
p='/etc/quiet-helper-cloud-test/providers.json'
try:
    sys.stdin=open('/dev/tty','r',encoding='utf-8',errors='replace')
except OSError:
    raise SystemExit('Запустите в интерактивном терминале.')
if action=='configure':
    if os.path.exists(p) and input('Заменить существующую конфигурацию провайдеров? [yes/no]: ').strip()!='yes':
        raise SystemExit('Отменено; ничего не изменено.')
    allkey=getpass.getpass('AllTokens API key: ').strip()
    polzakey=getpass.getpass('Polza API key: ').strip()
    if not allkey or not polzakey:
        raise SystemExit('Оба ключа обязательны; ничего не сохранено.')
    primary=input('Основной провайдер (polza/alltokens, polza по умолчанию): ').strip().lower() or 'polza'
    embedding=input('Провайдер эмбеддингов (alltokens/polza, alltokens по умолчанию): ').strip().lower() or 'alltokens'
    if primary not in ('polza','alltokens') or embedding not in ('polza','alltokens'):
        raise SystemExit('Неизвестный провайдер.')
    # The model-space version increments for an explicit reconfiguration.
    previous={}
    if os.path.exists(p):
        with open(p) as f: previous=json.load(f)
    from datetime import datetime, timezone
    cfg=dict(pilotEnabled=False,alltokensKey=allkey,polzaKey=polzakey,primaryProvider=primary,embeddingProvider=embedding,
        embeddingIndexVersion='pilot-'+datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S'),
        pilotMaxGrantKop=1000,pilotDailyBudgetKop=2000)
else:
    if not os.path.exists(p): raise SystemExit('Сначала configure.')
    with open(p) as f: cfg=json.load(f)
    if action=='enable':
        print('Только ручные пилотные коды смогут расходовать AI-баланс: максимум 10 ₽ на код и 20 ₽ учтённого бюджета за 24 часа. Это резервная оценка, а не банковская гарантия; выставьте лимиты ключей у провайдеров.')
        confirm=explicit_confirmation or input('Включить ограниченный реальный пилот? Введите ENABLE: ').strip()
        if '\uFFFD' in confirm:
            raise SystemExit('Терминал передал некорректный UTF-8. Повторите команду и введите ENABLE в английской раскладке; ничего не включено.')
        if confirm!='ENABLE':
            raise SystemExit('Отменено; ничего не включено.')
        cfg['pilotEnabled']=True
    else: cfg['pilotEnabled']=False
fd,tmp=tempfile.mkstemp(dir=os.path.dirname(p))
try:
    os.fchown(fd,0,grp.getgrnam('qh-cloud-test').gr_gid)
    os.fchmod(fd,0o640)
    with os.fdopen(fd,'w') as f: json.dump(cfg,f,indent=2)
    os.replace(tmp,p)
finally:
    if os.path.exists(tmp): os.unlink(tmp)
print('Настройки сохранены. pilotEnabled='+str(cfg['pilotEnabled']).lower())
PY
systemctl restart quiet-helper-cloud-test.service
