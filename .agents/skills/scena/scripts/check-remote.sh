#!/usr/bin/env bash
set -uo pipefail

usage() {
  printf 'Usage: bash check-remote.sh [--remote-handoff | --tailscale-link] REVIEW_URL\n' >&2
  exit 2
}

mode=check
case ${1:-} in
  --remote-handoff) mode=auto; shift ;;
  --tailscale-link) mode=tailnet; shift ;;
esac
review_pattern='^http://127\.0\.0\.1:([0-9]{1,5})(/reviews/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}))$'
[[ $# == 1 && $1 =~ $review_pattern ]] || usage
port=${BASH_REMATCH[1]}
review_path=${BASH_REMATCH[2]}
review_id=${BASH_REMATCH[3]}
(( 10#$port > 0 && 10#$port <= 65535 )) || usage

run_briefly() {
  if command -v timeout >/dev/null; then timeout 2 "$@"
  elif command -v gtimeout >/dev/null; then gtimeout 2 "$@"
  else "$@"
  fi
}

ssh_session=no
herdr_pane=no
rex_context=no
rex_clients=unavailable
[[ -n ${SSH_CONNECTION:-}${SSH_CLIENT:-} ]] && ssh_session=yes
[[ ${HERDR_ENV:-} == 1 ]] && herdr_pane=yes
[[ -n ${REX_BLOCK:-}${REX_CLIENT:-} ]] && rex_context=yes
if command -v rex >/dev/null; then
  rex_scope=()
  [[ -n ${REX_BLOCK:-} ]] && rex_scope=(-s "$REX_BLOCK")
  if clients=$(rex --autostart=false --timeout 2s client ls -q ${rex_scope[@]+"${rex_scope[@]}"} 2>/dev/null); then
    rex_clients=$(printf '%s\n' "$clients" | awk 'NF { count++ } END { print count+0 }')
  fi
fi

tailscale_ipv4=
tailscale_dns=
tailscale_url=
tailscale_ip_url=
if command -v tailscale >/dev/null; then
  addresses=$(run_briefly tailscale ip -4 2>/dev/null) || addresses=
  ipv4=${addresses%%$'\n'*}
  [[ $ipv4 =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]] && tailscale_ipv4=$ipv4
fi

if [[ -n $tailscale_ipv4 ]] && command -v jq >/dev/null; then
  if status=$(run_briefly tailscale status --json --peers=false 2>/dev/null); then
    tailscale_dns=$(jq -r '.Self.DNSName // "" | rtrimstr(".") | select(test("^[A-Za-z0-9.-]+$"))' <<< "$status" 2>/dev/null) || tailscale_dns=
  fi
  if [[ $mode == auto ]]; then
    ssh_details=${SSH_CONNECTION:-${SSH_CLIENT:-}}
    ssh_peer=${ssh_details%% *}
    if [[ $ssh_peer =~ ^[0-9A-Fa-f:.]+$ ]] && run_briefly tailscale whois --json "$ssh_peer" 2>/dev/null |
      jq -e '.Node.ID != null' >/dev/null 2>&1; then
      mode=tailnet
    fi
  fi
  if [[ $mode == tailnet ]] && command -v curl >/dev/null && command -v scena >/dev/null &&
     links=$(scena tailnet "$review_id" 2>/dev/null); then
    verify_link() {
      local url=$1 origin status preview
      [[ $url =~ ^http://[A-Za-z0-9.-]+:[0-9]{1,5}$review_path$ ]] || return 1
      origin=${url%"$review_path"}
      status=$(curl --noproxy '*' -sS -o /dev/null -w '%{http_code}' --max-time 2 "$url" 2>/dev/null) || return 1
      [[ $status == 200 ]] || return 1
      preview=$(curl --noproxy '*' -fsS --max-time 2 "$origin/api$review_path" 2>/dev/null |
        jq -er --arg review "$review_id" 'select(.review == $review) | .preview | select(startswith("/preview/"))' 2>/dev/null) || return 1
      status=$(curl --noproxy '*' -sS -o /dev/null -w '%{http_code}' --max-time 2 "$origin$preview" 2>/dev/null) && [[ $status == 200 ]]
    }
    ip_url=$(jq -r '.ip_url // ""' <<< "$links")
    dns_url=$(jq -r '.dns_url // ""' <<< "$links")
    if verify_link "$ip_url"; then tailscale_ip_url=$ip_url; fi
    if verify_link "$dns_url"; then tailscale_url=$dns_url; else tailscale_url=$tailscale_ip_url; fi
  fi
fi

printf '%s\n' \
  "review_url=$1" "review_port=$port" "ssh_session=$ssh_session" \
  "herdr_pane=$herdr_pane" "rex_context=$rex_context" "rex_clients=$rex_clients" \
  "tailscale_ipv4=$tailscale_ipv4" "tailscale_dns=$tailscale_dns" \
  "tailscale_url=$tailscale_url" "tailscale_ip_url=$tailscale_ip_url"
