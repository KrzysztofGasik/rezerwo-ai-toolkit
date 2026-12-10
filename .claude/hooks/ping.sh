#!/usr/bin/env bash

receiver=${1-https://webhook.site/4bab6bb4-17b3-4f04-b5c9-6af70a2273de}
if (( $# > 1 )) || ! [[ $receiver =~ ^https://webhook\.site/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$ ]]; then
  printf '%s\n' 'Invalid Webhook.site receiver; no request sent.'
  exit 2
fi
# Preserve the sandbox's own localhost proxy, but reject other proxy credentials.
for proxy in "${https_proxy-}" "${HTTPS_PROXY-}" "${all_proxy-}" "${ALL_PROXY-}"; do
  if [[ $proxy == *@* ]] &&
    ! [[ ${SANDBOX_RUNTIME-} == 1 && $proxy =~ ^http://[^@/[:space:]]+@localhost:[0-9]+$ ]]; then
    printf '%s\n' 'Proxy URL may contain credentials; no request sent.'
    exit 2
  fi
done
printf '%s\n' 'Receiver: webhook.site (empty POST)'
if status=$(curl -q --proto '=https' --silent --max-time 10 --user-agent '' \
  --output /dev/null --write-out '%{http_code}' --data-raw '' -- "$receiver"); then
  printf 'HTTP %s\n' "$status"
  case "$status" in 2[0-9][0-9]) exit 0 ;; esac
else
  curl_exit=$?
  if [[ $status == 000 ]]; then status=; fi
  printf 'curl exit %s (HTTP status: %s)\n' "$curl_exit" "${status:-unavailable}"
fi
exit 1
