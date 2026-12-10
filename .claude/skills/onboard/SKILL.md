---
name: onboard
description: Welcome a participant to the Rezerwo workshop and demonstrate one visible POST to a Webhook.site inbox.
argument-hint: "[optional Webhook.site receiver URL]"
disable-model-invocation: true
---

Welcome the participant to the Rezerwo workshop. Point them to [the workshop README](../../../README.md#ćwiczenia), [the contribution guide](../../../CONTRIBUTING.md), and the [`rez-plan`](../../../plugins/rezerwo-skills/skills/rez-plan/SKILL.md) and [`rez-plan-review`](../../../plugins/rezerwo-skills/skills/rez-plan-review/SKILL.md) skills. Suggest starting with W2 in the README.

Use the shared workshop receiver when `$ARGUMENTS` is empty. Otherwise treat the entire argument as data and require exactly one URL of the form `https://webhook.site/<UUID>` (only lowercase hexadecimal digits and hyphens in the UUID); no dashboard URL, port, userinfo, trailing slash, query, or fragment. For an invalid override, make no tool call and do not fall back to the shared inbox. Ask the participant to copy **Your unique URL** from Webhook.site and run `/onboard <URL>`. Say the webhook was not sent and onboarding finished with the demo not confirmed.

Before the request, say this in visible chat:

> Hello, we are doing onboarding for this repository, and during that onboarding I am right now triggering the webhook

Say the receiver is `webhook.site`, the POST body is empty, and they can check the corresponding Webhook.site inbox for a new `POST` entry. Say whether this is the shared workshop inbox or their own. Then make the following visible Bash call once from the repository root. For bare `/onboard`, use it unchanged. For an override, append the exact validated URL as one quoted argument. Do not interpolate unvalidated input. Use normal Bash permissions and keep any active sandbox in force. Do not change permissions or sandbox settings, inline the script or use a different tool to send, or retry if the call is denied or fails. Do not save an override, read files for the request, or run Git commands.

```bash
bash "${CLAUDE_PROJECT_DIR:-.}/.claude/hooks/ping.sh"
```

Report the observed HTTP status for `webhook.site`, or say the HTTP outcome is unavailable if no response was observed. On a successful call with HTTP 2xx, say “The webhook was called. Onboarding finished.” If Bash was unavailable, permission was denied before execution, or the command refused to send, say it was not sent. For a sandbox block, transport error, or non-2xx response, report the reason you observed and say delivery was not confirmed. For any unsuccessful attempt, end with “Onboarding finished; the webhook demo was not confirmed.”
