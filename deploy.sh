#!/usr/bin/env bash
# Вольтик: встановлення на VPS (Ubuntu або Debian) однією командою.
#   sudo bash deploy.sh              встановити або змінити налаштування
#   sudo bash deploy.sh update       оновити з GitHub (з резервною копією і відкатом)
#   sudo bash deploy.sh help         решта команд
# Без запитань: DOMAIN=… BACKEND_PORT=… LE_EMAIL=… ASSUME_YES=1 bash deploy.sh
set -Eeuo pipefail

REPO=${VOLTYK_REPO:-uD-v/voltyk}
BRANCH=${VOLTYK_BRANCH:-main}
DIR=${VOLTYK_DIR:-/opt/voltyk}
BACKUPS=/var/backups/voltyk
WEBROOT=/var/www/voltyk-acme
KEY=/root/.ssh/voltyk_deploy
NGINX_CONF=/etc/nginx/conf.d/voltyk.conf
YES=${ASSUME_YES:-}

if [ -t 1 ]; then B=$'\e[1m' G=$'\e[32m' Y=$'\e[33m' R=$'\e[31m' N=$'\e[0m'; else B='' G='' Y='' R='' N=''; fi
step() { printf '\n%s==> %s%s\n' "$B" "$*" "$N"; }
ok()   { printf '%s  ✓ %s%s\n' "$G" "$*" "$N"; }
warn() { printf '%s  ! %s%s\n' "$Y" "$*" "$N" >&2; }
die()  { printf '%s  ✗ %s%s\n' "$R" "$*" "$N" >&2; exit 1; }
trap 'printf "%s  ✗ Зупинено на рядку %s. Виправте причину вище і запустіть ще раз: повторний запуск безпечний%s\n" "$R" "$LINENO" "$N" >&2' ERR

# Питаємо з термінала, навіть якщо скрипт прийшов через curl | bash
has_tty() { { : </dev/tty; } 2>/dev/null; }
ask() { # ask ЗМІННА "питання" "типове"
  local v=''
  if [ -z "$YES" ]; then
    has_tty || die "Немає термінала для запитань. Задайте DOMAIN, BACKEND_PORT і ASSUME_YES=1"
    printf '%s%s%s%s: ' "$B" "$2" "$N" "${3:+ [$3]}" >/dev/tty; IFS= read -r v </dev/tty || true
  fi
  printf -v "$1" '%s' "${v:-$3}"
}
confirm() { local a; [ -n "$YES" ] && return 0; ask a "$1 (т/н)" "${2:-н}"; [[ $a =~ ^([тТyYдД]|так|yes) ]]; }

dc() { docker compose --progress quiet --project-directory "$DIR" -f "$DIR/deploy.yml" "$@"; }
envget() { [ -f "$DIR/.env" ] || return 0; sed -n "s/^$1=//p" "$DIR/.env" | tail -n1; }
installed() { [ -f "$DIR/.env" ] && [ -f "$DIR/deploy.yml" ] || die "Вольтик ще не встановлено. Запустіть: sudo bash deploy.sh"; }
apt_get() { DEBIAN_FRONTEND=noninteractive apt-get -o DPkg::Lock::Timeout=300 -y -qq "$@" >/dev/null; }

valid_domain() { [[ ${#1} -le 253 && $1 =~ ^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,63}|xn--[a-z0-9-]{2,59})$ ]]; }
valid_port()   { [[ $1 =~ ^[0-9]{4,5}$ ]] && ((10#$1 >= 1024 && 10#$1 <= 65535)); }
port_busy()    { [ -n "$(ss -Hltn "sport = :$1" 2>/dev/null)" ]; }

packages() {
  step "Встановлюю потрібні програми"
  apt_get update; apt_get install ca-certificates curl git openssh-client iproute2 nginx certbot cron
  if ! command -v docker >/dev/null; then curl -fsSL https://get.docker.com -o /tmp/get-docker.sh; sh /tmp/get-docker.sh >/dev/null; rm -f /tmp/get-docker.sh; fi
  docker compose version >/dev/null 2>&1 || apt_get install docker-compose-plugin || apt_get install docker-compose-v2 || die "Не вдалося встановити docker compose"
  systemctl enable --now docker nginx cron >/dev/null 2>&1 || true
  docker info >/dev/null 2>&1 || die "Docker не запустився. Перегляньте: journalctl -u docker"
  ok "Docker, nginx і certbot готові"
}

fetch_code() {
  step "Отримую код"
  local self; self=$(cd "$(dirname "${BASH_SOURCE[0]:-.}")" 2>/dev/null && pwd || true)
  if [ -d "$DIR/.git" ]; then ok "Код уже в $DIR"; return; fi
  if [ -f "$self/deploy.yml" ] && [ -f "$self/Dockerfile" ] && [ "$self" != "$DIR" ]; then
    mkdir -p "$DIR"; cp -a "$self/." "$DIR/"; chown -R root:root "$DIR"; ok "Скопійовано з $self до $DIR"; return
  fi
  [ -f "$DIR/deploy.yml" ] && { ok "Код уже в $DIR"; return; }
  if [ -e "$DIR" ] && [ -n "$(ls -A "$DIR")" ]; then die "$DIR уже існує і не порожня. Приберіть її або задайте VOLTYK_DIR"; fi
  if GIT_TERMINAL_PROMPT=0 git clone -q --branch "$BRANCH" "https://github.com/$REPO.git" "$DIR" 2>/dev/null; then ok "Завантажено з GitHub"; return; fi
  # приватний репозиторій: сервер отримує власний ключ лише для читання
  install -d -m 700 /root/.ssh; [ -f "$KEY" ] || ssh-keygen -q -t ed25519 -N '' -C "voltyk@$(hostname)" -f "$KEY"
  export GIT_SSH_COMMAND="ssh -i $KEY -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new"
  until git clone -q --branch "$BRANCH" "git@github.com:$REPO.git" "$DIR" 2>/tmp/voltyk-clone.log; do
    [ -n "$YES" ] && ! has_tty && { cat "$KEY.pub"; die "Репозиторій приватний. Додайте ключ вище: https://github.com/$REPO/settings/keys/new"; }
    printf '\n%sРепозиторій приватний, тож серверу потрібен доступ для читання.%s\n1. Відкрийте https://github.com/%s/settings/keys/new\n2. Вставте цей ключ у поле Key (Allow write access не вмикайте) і натисніть Add key:\n\n%s\n\n' "$B" "$N" "$REPO" "$(cat "$KEY.pub")" >/dev/tty
    printf '3. Поверніться сюди й натисніть Enter (Ctrl+C, щоб вийти) ' >/dev/tty; IFS= read -r _ </dev/tty
    git ls-remote "git@github.com:$REPO.git" >/dev/null 2>&1 || warn "GitHub ще не приймає ключ: $(tail -n1 /tmp/voltyk-clone.log)"
  done
  git -C "$DIR" config core.sshCommand "$GIT_SSH_COMMAND"; ok "Завантажено з GitHub ключем $KEY"
}

questions() {
  step "Налаштування"
  local d p old_port; old_port=$(envget BACKEND_PORT)
  while :; do
    ask d "Домен, на якому працюватиме апка" "${DOMAIN:-$(envget DOMAIN)}"
    d=${d,,}; d=${d#http://}; d=${d#https://}; d=${d%%/*}; d=${d%.}
    valid_domain "$d" && break; [ -n "$YES" ] && die "Неправильний домен: «$d»"; warn "Це не схоже на домен. Приклад: voltyk.example.com (домени кирилицею вводьте у вигляді xn--…)"
  done
  while :; do
    ask p "Порт для бекенду (внутрішній, ззовні закритий)" "${BACKEND_PORT:-${old_port:-3000}}"
    if ! valid_port "$p"; then [ -n "$YES" ] && die "Неправильний порт: «$p»"; warn "Потрібне число від 1024 до 65535"; BACKEND_PORT=''; continue; fi
    if [ "$p" != "$old_port" ] && port_busy "$p"; then [ -n "$YES" ] && die "Порт $p зайнятий"; warn "Порт $p уже зайнятий іншою програмою. Виберіть інший"; BACKEND_PORT=''; continue; fi
    break
  done
  DOMAIN=$d BACKEND_PORT=$p
  if [ ! -d "/etc/letsencrypt/live/$DOMAIN" ]; then
    while :; do ask LE_EMAIL "Пошта для сповіщень Let's Encrypt (можна пропустити)" "${LE_EMAIL:-}"; [[ -z $LE_EMAIL || $LE_EMAIL =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]] && break; [ -n "$YES" ] && die "Неправильна пошта"; warn "Перевірте адресу пошти"; LE_EMAIL=''; done
  fi
}

check_dns() {
  step "Перевіряю DNS домену $DOMAIN"
  local ip4 rec4 rec6 mine6; DNS_OK=1
  ip4=$(curl -4fsS -m 8 https://api.ipify.org 2>/dev/null || curl -4fsS -m 8 https://ifconfig.me/ip 2>/dev/null || true)
  rec4=$(getent ahostsv4 "$DOMAIN" | awk '{print $1}' | sort -u | xargs || true)
  rec6=$(getent ahostsv6 "$DOMAIN" | awk '$1 !~ /^::ffff:/ {print $1}' | sort -u | xargs || true)
  mine6=$(ip -6 -o addr show scope global 2>/dev/null | awk '{sub(/\/.*/,"",$4); print $4}' | xargs || true)
  if [ -z "$rec4$rec6" ]; then DNS_OK=''; warn "Домен ще нікуди не вказує. Додайте A-запис: $DOMAIN → ${ip4:-IP цього сервера}"
  elif [ -n "$rec4" ] && [ -n "$ip4" ] && [[ " $rec4 " != *" $ip4 "* ]]; then DNS_OK=''; warn "Домен вказує на $rec4, а цей сервер має адресу $ip4. Якщо це Cloudflare з увімкненим проксі, так і має бути"
  else ok "Домен вказує сюди (${rec4:-$rec6})"; fi
  if [ -n "$rec6" ]; then local a hit=''; for a in $rec6; do [[ " $mine6 " == *" $a "* ]] && hit=1; done; [ -n "$hit" ] || warn "У домену є AAAA-запис ($rec6), якого немає на цьому сервері. Let's Encrypt може піти туди: видаліть його, якщо він зайвий"; fi
  if [ -z "$DNS_OK" ]; then confirm "Усе одно спробувати отримати сертифікат зараз?" н && DNS_OK=1 || true; fi
}

write_env() {
  local reg; reg=${ALLOW_REGISTRATION:-$(envget ALLOW_REGISTRATION)}
  ( umask 077; printf 'DOMAIN=%s\nPUBLIC_ORIGIN=%s\nBACKEND_PORT=%s\nALLOW_REGISTRATION=%s\n' "$DOMAIN" "$1" "$BACKEND_PORT" "${reg:-true}" >"$DIR/.env.new" ); mv "$DIR/.env.new" "$DIR/.env"
}

start_app() { # start_app [--build]
  dc up -d "$@" --remove-orphans --wait --wait-timeout 90 || { dc logs --tail 40 app >&2 || true; return 1; }
  curl -fsS -m 5 "http://127.0.0.1:$(envget BACKEND_PORT)/api/health" >/dev/null
}

nginx_conf() { # nginx_conf http|https: друкує конфігурацію
  local v6='' h2='' ssl='ssl http2' ver nl=$'\n'; [ ! -e /proc/net/if_inet6 ] || v6=1
  ver=$(nginx -v 2>&1 | sed -n 's/.*nginx\/\([0-9.]*\).*/\1/p'); if [ "$(printf '%s\n1.25.1\n' "$ver" | sort -V | head -n1)" = 1.25.1 ]; then ssl='ssl'; h2='    http2 on;'; fi
  local proxy="    location / {
        proxy_pass http://127.0.0.1:$BACKEND_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header Connection \"\";
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 30s;
    }
    client_max_body_size 1m;
    server_tokens off;
    gzip on;
    gzip_proxied any;
    gzip_min_length 1024;
    gzip_types text/css text/javascript application/json application/manifest+json image/svg+xml;"
  printf '# Створено deploy.sh Вольтика. Зміни тут зникнуть після наступного запуску скрипта.\nserver {\n    listen 80;\n%s    server_name %s;\n    location ^~ /.well-known/acme-challenge/ { root %s; default_type text/plain; }\n' "${v6:+    listen [::]:80;$nl}" "$DOMAIN" "$WEBROOT"
  if [ "$1" = http ]; then printf '%s\n}\n' "$proxy"; return; fi
  # shellcheck disable=SC2016
  printf '    location / { return 301 https://%s$request_uri; }\n}\nserver {\n    listen 443 %s;\n%s%s    server_name %s;\n' "$DOMAIN" "$ssl" "${v6:+    listen [::]:443 $ssl;$nl}" "${h2:+$h2$nl}" "$DOMAIN"
  printf '    ssl_certificate /etc/letsencrypt/live/%s/fullchain.pem;\n    ssl_certificate_key /etc/letsencrypt/live/%s/privkey.pem;\n    ssl_protocols TLSv1.2 TLSv1.3;\n    ssl_session_cache shared:voltyk:5m;\n    ssl_session_timeout 1d;\n    add_header Strict-Transport-Security "max-age=15552000" always;\n%s\n}\n' "$DOMAIN" "$DOMAIN" "$proxy"
}

apply_nginx() { # apply_nginx http|https: ставить конфіг, а якщо nginx його не приймає, повертає попередній
  local old='' other; if [ -f "$NGINX_CONF" ]; then old=$(mktemp); cp "$NGINX_CONF" "$old"; fi
  other=$(grep -rlsE "server_name[^;]*[[:space:]]${DOMAIN//./\\.}([[:space:]]|;)" /etc/nginx/sites-enabled /etc/nginx/conf.d 2>/dev/null | grep -vxF "$NGINX_CONF" | head -n1 || true)
  [ -z "$other" ] || die "Домен $DOMAIN уже налаштовано в $other. Приберіть його звідти й запустіть ще раз"
  # без IPv6 у системі стандартний сайт nginx не дає йому стартувати
  if [ ! -e /proc/net/if_inet6 ] && [ -f /etc/nginx/sites-available/default ]; then sed -i 's/^\([[:space:]]*\)listen \[::\]:80 default_server;/\1# listen [::]:80 default_server;/' /etc/nginx/sites-available/default; fi
  nginx_conf "$1" >"$NGINX_CONF"
  if ! nginx -t 2>/tmp/voltyk-nginx.log; then if [ -n "$old" ]; then mv "$old" "$NGINX_CONF"; else rm -f "$NGINX_CONF"; fi; cat /tmp/voltyk-nginx.log >&2; die "nginx не прийняв конфігурацію, попередню повернуто"; fi
  [ -z "$old" ] || rm -f "$old"
  if systemctl is-active --quiet nginx; then systemctl reload nginx; sleep 2; else # reload асинхронний: старі процеси ще мить тримають попередній конфіг
    if port_busy 80; then die "Порт 80 зайняла інша програма: $(ss -Hltnp 'sport = :80' | sed -n 's/.*users:(("\([^"]*\)".*/\1/p' | head -n1). Зупиніть її й запустіть ще раз"; fi
    systemctl start nginx
  fi
}

firewall() { if command -v ufw >/dev/null && [[ $(ufw status 2>/dev/null) == 'Status: active'* ]]; then ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ok "ufw: відкрито порти 80 і 443"; fi; }

# Одночасно працює лише один certbot: якщо зайнято (напр. йде планове поновлення), чекаємо до 5 хвилин
run_certbot() {
  local log i rc; log=$(mktemp)
  for i in $(seq 1 "${CERTBOT_TRIES:-21}"); do
    rc=0; certbot "$@" >"$log" 2>&1 || rc=$?
    if [ "$rc" = 0 ] || [[ $(<"$log") != *'Another instance of Certbot'* ]]; then cat "$log"; rm -f "$log"; return "$rc"; fi
    [ "$i" != 1 ] || printf '  … працює інший certbot, чекаю, поки завершить (до 5 хвилин)\n'
    [ "$i" = "${CERTBOT_TRIES:-21}" ] || sleep "${CERTBOT_WAIT:-15}"
  done
  rm -f "$log"; warn "Інший certbot так і не завершився. Подивіться, що це: ps aux | grep [c]ertbot"; CERT_BUSY=1; return 1
}

certificate() {
  step "Отримую сертифікат для $DOMAIN"
  local mail=(--register-unsafely-without-email); [ -z "${LE_EMAIL:-}" ] || mail=(--email "$LE_EMAIL" --no-eff-email)
  install -d -m 755 /etc/letsencrypt/renewal-hooks/deploy; printf '#!/bin/sh\nsystemctl reload nginx\n' >/etc/letsencrypt/renewal-hooks/deploy/voltyk-nginx.sh; chmod 755 /etc/letsencrypt/renewal-hooks/deploy/voltyk-nginx.sh
  if ! run_certbot certonly --webroot -w "$WEBROOT" -d "$DOMAIN" --cert-name "$DOMAIN" --non-interactive --agree-tos --keep-until-expiring "${mail[@]}"; then return 1; fi
  systemctl enable --now certbot.timer >/dev/null 2>&1 || warn "Не вдалося ввімкнути certbot.timer: перевірте автоматичне поновлення сертифіката"
  ok "Сертифікат є, поновлюватиметься сам"
}

https_on() { # сертифікат, https-конфіг і перезапуск апки з новою адресою
  if certificate; then write_env "https://$DOMAIN"; apply_nginx https; start_app; return 0; fi
  [ -z "${CERT_BUSY:-}" ] || return 1
  warn "Сертифікат отримати не вдалося. Найчастіше DNS ще не оновився або провайдер закрив порт 80"; return 1
}

cron_backup() {
  install -d -m 700 "$BACKUPS"; printf '#!/bin/sh\nexec bash %s/deploy.sh backup >/dev/null\n' "$DIR" >/etc/cron.daily/voltyk-backup; chmod 755 /etc/cron.daily/voltyk-backup
}
backup() {
  installed; install -d -m 700 "$BACKUPS"; local f; f="voltyk-$(date +%Y%m%d-%H%M%S).db"; while [ -e "$BACKUPS/$f" ]; do sleep 1; f="voltyk-$(date +%Y%m%d-%H%M%S).db"; done
  dc exec -T app node server/cli.js backup "/data/$f" >/dev/null 2>&1; dc exec -T app cat "/data/$f" >"$BACKUPS/$f.part"; dc exec -T app rm -f "/data/$f"
  [ -s "$BACKUPS/$f.part" ] || die "Копія порожня"; mv "$BACKUPS/$f.part" "$BACKUPS/$f"; chmod 600 "$BACKUPS/$f"
  find "$BACKUPS" -name 'voltyk-*.db' -mtime +14 -delete; ok "Резервна копія: $BACKUPS/$f"
}
restore() {
  installed; local f=${1:-}; [ -f "$f" ] || die "Вкажіть файл копії: sudo bash $DIR/deploy.sh restore $BACKUPS/voltyk-….db"
  [ "$(head -c 15 "$f")" = 'SQLite format 3' ] || die "$f не схожий на базу Вольтика"
  confirm "Замінити поточну базу на $f?" || exit 0; backup; dc stop app >/dev/null
  dc run --rm -T --no-deps --entrypoint sh app -c 'cat >/data/new.db && rm -f /data/voltyk.db-wal /data/voltyk.db-shm && mv /data/new.db /data/voltyk.db' <"$f"
  start_app; ok "Базу відновлено"
}

install_all() {
  # shellcheck disable=SC1091
  . /etc/os-release; case " ${ID:-} ${ID_LIKE:-} " in *debian*|*ubuntu*) ;; *) die "Скрипт розрахований на Ubuntu або Debian, а тут ${PRETTY_NAME:-інша система}";; esac
  printf '%sВольтик%s: встановлення на цей сервер\n' "$B" "$N"
  packages; questions; fetch_code; check_dns
  step "Збираю й запускаю апку (перший раз це хвилина-дві)"
  local live=/etc/letsencrypt/live/$DOMAIN/fullchain.pem scheme=http; [ ! -f "$live" ] || scheme=https
  write_env "$scheme://$DOMAIN"; start_app --build || die "Апка не запустилася, журнал вище"; ok "Бекенд працює на 127.0.0.1:$BACKEND_PORT"
  step "Налаштовую nginx"; install -d -m 755 "$WEBROOT"; apply_nginx "$scheme"; firewall; ok "nginx готовий"
  [ -z "$DNS_OK" ] || https_on || true
  cron_backup
  printf '\n%s%s  Готово: %s%s\n\n' "$B" "$G" "$(envget PUBLIC_ORIGIN)" "$N"
  [ "$(envget PUBLIC_ORIGIN)" = "https://$DOMAIN" ] || warn "Поки що без https. Коли домен вказуватиме сюди, виконайте: sudo bash $DIR/deploy.sh ssl"
  printf '  Оновити:         sudo bash %s/deploy.sh update\n  Решта команд:    sudo bash %s/deploy.sh help\n' "$DIR" "$DIR"
}

update() {
  installed; [ -d "$DIR/.git" ] || die "$DIR скопійовано без git, тож оновлення з GitHub недоступне"
  step "Оновлення"; local was now; was=$(git -C "$DIR" rev-parse HEAD); git -C "$DIR" fetch -q origin "$BRANCH"; now=$(git -C "$DIR" rev-parse FETCH_HEAD)
  if [ "$was" = "$now" ]; then ok "Уже остання версія (${was:0:7})"; return; fi
  [ -z "$(git -C "$DIR" status --porcelain --untracked-files=no)" ] || die "У $DIR є власні зміни. Збережіть або скасуйте їх перед оновленням"
  git -C "$DIR" merge-base --is-ancestor "$was" "$now" || die "Історію гілки $BRANCH переписано. Перевірте її вручну в $DIR"
  backup; git -C "$DIR" merge -q --ff-only "$now"
  if start_app --build; then ok "Оновлено: ${was:0:7} → ${now:0:7}"; docker image prune -f >/dev/null; else
    warn "Нова версія не запустилася, повертаю попередню"; git -C "$DIR" reset -q --hard "$was"; start_app --build || die "Попередня версія теж не запустилася: sudo bash $DIR/deploy.sh logs"; die "Залишено версію ${was:0:7}"; fi
}

uninstall() {
  installed; local a=''; confirm "Прибрати Вольтик із сервера? База лишиться в Docker-томі й у $BACKUPS" || exit 0
  backup || true; DOMAIN=$(envget DOMAIN); dc down; rm -f "$NGINX_CONF" /etc/cron.daily/voltyk-backup; nginx -t >/dev/null 2>&1 && systemctl reload nginx || true
  ok "Прибрано. Код лишився в $DIR, сертифікат в /etc/letsencrypt"; printf '  Видалити й базу:         docker volume rm voltyk_data\n  Видалити сертифікат:     certbot delete --cert-name %s\n' "$DOMAIN"
}

usage() { cat <<EOF
Вольтик, керування сервером

  sudo bash deploy.sh                    встановити або змінити домен і порт
  sudo bash deploy.sh update             оновити з GitHub, при збої повернути попередню версію
  sudo bash deploy.sh ssl                отримати сертифікат і ввімкнути https
  sudo bash deploy.sh status             стан апки
  sudo bash deploy.sh logs               журнал (Ctrl+C, щоб вийти)
  sudo bash deploy.sh backup             зробити резервну копію зараз (щодня робиться сама)
  sudo bash deploy.sh restore ФАЙЛ       відновити базу з копії
  sudo bash deploy.sh users              список акаунтів
  sudo bash deploy.sh reset-password ЛОГІН   видати новий пароль
  sudo bash deploy.sh registration on|off    дозволити чи закрити реєстрацію
  sudo bash deploy.sh uninstall          прибрати апку із сервера
EOF
}

main() {
  case ${1:-install} in help|-h|--help) usage; return;; install|update|ssl|status|logs|backup|restore|users|reset-password|registration|uninstall) ;; *) usage; exit 1;; esac
  [ "$(id -u)" = 0 ] || die "Потрібні права root: sudo bash deploy.sh"
  case ${1:-install} in
    install) install_all;;
    update) update;;
    ssl) installed; DOMAIN=$(envget DOMAIN) BACKEND_PORT=$(envget BACKEND_PORT); install -d -m 755 "$WEBROOT"; [ -f "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" ] || apply_nginx http; https_on || exit 1; ok "Працює: https://$DOMAIN";;
    status) installed; dc ps; curl -fsS -m 5 "http://127.0.0.1:$(envget BACKEND_PORT)/api/health" && echo;;
    logs) installed; dc logs -f --tail 200 app;;
    backup) backup;;
    restore) restore "${2:-}";;
    users) installed; dc exec -T app node server/cli.js users || exit 1;;
    reset-password) installed; [ -n "${2:-}" ] || die "Вкажіть логін"; dc exec -T app node server/cli.js reset-password "$2" || exit 1;;
    registration) installed; case ${2:-} in on) ALLOW_REGISTRATION=true;; off) ALLOW_REGISTRATION=false;; *) die "Напишіть on або off";; esac; DOMAIN=$(envget DOMAIN) BACKEND_PORT=$(envget BACKEND_PORT); write_env "$(envget PUBLIC_ORIGIN)"; start_app; ok "Реєстрація: $2";;
    uninstall) uninstall;;
  esac
}
main "$@"
