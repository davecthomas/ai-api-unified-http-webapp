# Local harness for the ai-api-unified-http browser console.
# `make help` lists targets. A Vite + React app: `make install` once, then
# `make serve`.

PORT ?= 3000

# Where the service is. The default matches the service's `make serve`. The
# console's own defaults are the service's dev keys (local-dev-key,
# local-admin-key); a real key goes in the console's Connection dialog, never
# in a URL, where it would land in shell and browser history.
API ?= http://localhost:8080
URL = http://localhost:$(PORT)/?base=$(API)

.PHONY: help install serve open check verify build hooks remote

help:
	@echo "install  npm ci"
	@echo "serve    dev server with hot reload on http://localhost:$(PORT)"
	@echo "open     same as serve, and opens a browser"
	@echo "verify   typecheck, lint, test, and build: what CI runs"
	@echo "build    production bundle in dist/"
	@echo "check    confirm the service is reachable and CORS admits this origin"
	@echo "remote   point the console at a Cloud Run deployment (PROJECT=<gcp-project-id>)"
	@echo "hooks    install the git hook that refuses a direct push to main"
	@echo ""
	@echo "vars     PORT=$(PORT)  API=$(API)"

install:
	@npm ci

verify:
	@npm run typecheck && npm run lint && npm run format:check && npm test && npm run build

build:
	@npm run build

# Git does not carry hooks through a clone, so this points git at the tracked
# .githooks directory. Run it once per clone.
hooks:
	@git config core.hooksPath .githooks
	@echo "core.hooksPath -> .githooks (direct pushes to main will be refused)"

# Point the console at a Cloud Run deployment instead of a local service.
#
# The base URL is resolved from the deployment rather than pasted, because a
# Cloud Run URL carries a generated hash that nobody remembers and that changes
# if the service is recreated.
#
# The key is deliberately NOT fetched. A deployed key spends real provider
# credits; the command to read it is printed instead. Paste it into the
# console's Connection dialog, which keeps it in one place you can clear.
REGION ?= us-central1
SERVICE ?= ai-api-unified-http

remote:
	@test -n "$(PROJECT)" || (echo "set PROJECT=<gcp-project-id>" && exit 1)
	@api=$$(gcloud run services describe $(SERVICE) --project=$(PROJECT) --region=$(REGION) --format='value(status.url)' 2>/dev/null); \
	test -n "$$api" || (echo "no service '$(SERVICE)' in $(PROJECT)/$(REGION)" && exit 1); \
	echo ""; \
	echo "  read the key:  gcloud secrets versions access latest --secret=HTTP_API_KEYS --project=$(PROJECT)"; \
	echo "                 (the value is label:key — paste the part after the colon)"; \
	echo ""; \
	$(MAKE) --no-print-directory open API="$$api"

serve:
	@echo ""
	@echo "  ── browser console ────────────────────────────────────────"
	@echo "  open:     $(URL)"
	@echo "  service:  $(API)"
	@echo "  Ctrl-C stops."
	@echo ""
	@npx vite --port $(PORT) --strictPort

open:
	@( sleep 1; open "$(URL)" 2>/dev/null || xdg-open "$(URL)" 2>/dev/null || true ) &
	@$(MAKE) serve

# The two failures worth catching before blaming the page: the service is not
# running, or it will not admit this origin.
check:
	@curl -sf $(API)/health > /dev/null \
		|| (echo "service not reachable at $(API) — run 'make serve' in the service repo, or check the URL" && exit 1)
	@echo "service:  $$(curl -s $(API)/health)"
	@printf "cors:     "
	@curl -s -o /dev/null -D - -X OPTIONS $(API)/v1/completions \
		-H "Origin: http://localhost:$(PORT)" \
		-H "Access-Control-Request-Method: POST" \
		-H "Access-Control-Request-Headers: authorization,content-type" \
		| grep -qi "access-control-allow-origin" \
		&& echo "http://localhost:$(PORT) is allowed" \
		|| echo "NOT allowed — set HTTP_CORS_ORIGINS on the service to include http://localhost:$(PORT)"
	@printf "auth:     "
	@test "$$(curl -s -o /dev/null -w '%{http_code}' -X POST $(API)/v1/tokens/count \
		-H 'content-type: application/json' -d '{"engine":"claude","prompt":"x"}')" = "401" \
		&& echo "gated (401 without a key, as expected)" \
		|| echo "NOT gated — the service is running without authentication"
