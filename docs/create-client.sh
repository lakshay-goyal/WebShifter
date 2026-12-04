#!/usr/bin/env bash
# Create an isolated client from either sibling boilerplate and prepare its inputs.
set -Eeuo pipefail

usage() {
  cat <<'USAGE'
Usage: ./create-client.sh <shopify|wordpress> "Client name" <one-time|premium> [--agent-packages <dir>]

Examples:
  ./create-client.sh shopify "Heeman Furniture" one-time
  ./create-client.sh wordpress "Heeman Furniture" premium

Always creates <agency repo>/clients/<client-slug>-<platform>/ (the repo's clients/ folder,
gitignored). AGENCY_CLIENTS_DIR in your shell is ignored, so a stale export cannot redirect it.

Optional starter packages: pass --agent-packages <dir> (or set AGENCY_AGENT_PACKAGES_DIR)
to copy <dir>/{email,whatsapp}/*.bundle.json into the client's agent-packages/ folder.
The client imports them as drafts from its own admin.
Requires Python 3.10+ and Git; WordPress also requires Bun.

The third argument selects the agent plugin tier. A client gets exactly one tier, never both:
  one-time  Email marketing, WhatsApp support and Pinterest Agent plugins. No premium
            plugin code is copied.
  premium   Email Premium, WhatsApp Premium and Pinterest Premium plugins. No one-time
            plugin code is copied (no native email flows/editor, WhatsApp chatbot builder
            or Pinterest launch workspace).
Both tiers include the tier-neutral engines the plugins run on (email ledger, WhatsApp
connection/inbox/STOP handling, Pinterest connection and catalog feed).

Copies the application, prepares context/ and commits the completed project.
Does not boot or deploy the app.
USAGE
}

fail() { printf 'Error: %s\n' "$*" >&2; exit 1; }

if [[ $# -eq 1 && ( "$1" == --help || "$1" == -h ) ]]; then
  usage
  exit 0
fi
agent_packages_dir="${AGENCY_AGENT_PACKAGES_DIR:-}"
if [[ $# -eq 4 && "$4" == --agent-packages=* ]]; then
  agent_packages_dir="${4#--agent-packages=}"
  [[ -n "$agent_packages_dir" ]] || fail '--agent-packages needs a directory.'
  set -- "$1" "$2" "$3"
elif [[ $# -eq 5 && "$4" == --agent-packages ]]; then
  agent_packages_dir="$5"
  [[ -n "$agent_packages_dir" ]] || fail '--agent-packages needs a directory.'
  set -- "$1" "$2" "$3"
fi
if [[ $# -ne 3 ]]; then usage >&2; exit 2; fi
if [[ -n "$agent_packages_dir" && ! -d "$agent_packages_dir" ]]; then
  fail "Agent packages directory not found: $agent_packages_dir"
fi
if [[ -n "$agent_packages_dir" ]] &&
   ! compgen -G "$agent_packages_dir/email/*.bundle.json" >/dev/null &&
   ! compgen -G "$agent_packages_dir/whatsapp/*.bundle.json" >/dev/null; then
  fail "No {email,whatsapp}/*.bundle.json files found in $agent_packages_dir"
fi

for executable in python3 git; do
  command -v "$executable" >/dev/null 2>&1 || fail "$executable is required."
done
python3 -c 'import sys; sys.exit(sys.version_info < (3, 10))' || fail 'Python 3.10+ is required.'

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
# This script lives in docs/; the boilerplates, harness source and exemplars live in boilerplate/.
boilerplate_dir="$(dirname -- "$script_dir")/boilerplate"
platform="$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]')"
case "$platform" in
  shopify|wordpress) ;;
  *) fail 'Platform must be shopify or wordpress.' ;;
esac
if [[ "$platform" == wordpress ]]; then
  command -v bun >/dev/null 2>&1 || fail 'Bun is required for WordPress scaffolding.'
fi

tier="$(printf '%s' "$3" | tr '[:upper:]' '[:lower:]')"
case "$tier" in
  one-time|onetime) tier='one-time' ;;
  premium) tier='premium' ;;
  *) fail 'Tier must be one-time or premium.' ;;
esac

# Agent plugins selectable per tier. one-time ships the one-time marketing agents;
# premium ships the premium plugin for every agent that has one.
plugin_catalog='[
  {"id":"email","name":"Email marketing","tier":"one-time","wordpress":"email-automation","shopify_route":"/app/email-editor"},
  {"id":"whatsapp","name":"WhatsApp support","tier":"one-time","wordpress":"whatsapp-automation","shopify_route":"/app/whatsapp"},
  {"id":"pinterest","name":"Pinterest Agent","tier":"one-time","wordpress":"pinterest-agent","shopify_route":"/app/pinterest-agent"},
  {"id":"email-premium","name":"Email Premium","tier":"premium","wordpress":"email-agent-premium","shopify_route":"/app/email-agent-premium"},
  {"id":"whatsapp-premium","name":"WhatsApp Premium","tier":"premium","wordpress":"whatsapp-agent-premium","shopify_route":"/app/whatsapp-premium"},
  {"id":"pinterest-premium","name":"Pinterest Premium","tier":"premium","wordpress":"pinterest-agent-premium","shopify_route":"/app/pinterest-agent-premium"}
]'

company_name="$2"
client_id="$(python3 - "$company_name" "$platform" <<'PY'
import hashlib
import re
import sys
import unicodedata

name = sys.argv[1].strip()
if not name or len(name) > 160 or any(unicodedata.category(c).startswith('C') for c in name):
    sys.exit('Client name must contain 1–160 printable characters.')
if '/' in name or '\\' in name or name in {'.', '..'}:
    sys.exit('Provide a company name, not a filesystem path.')
ascii_name = unicodedata.normalize('NFKD', name).encode('ascii', 'ignore').decode().lower()
slug = re.sub(r'[^a-z0-9]+', '-', ascii_name).strip('-')
if not slug:
    if not any(c.isalnum() for c in name):
        sys.exit('Client name must contain at least one letter or number.')
    slug = 'client-' + hashlib.sha256(name.encode()).hexdigest()[:12]
slug = slug[:64].rstrip('-')
print(slug + '-' + sys.argv[2])
PY
)"

template="$boilerplate_dir/$platform-boilerplate"
[[ -f "$template/package.json" ]] || fail "Missing boilerplate: $template"
for required in cli.py install_skills.py templates/guidelines.md; do
  [[ -f "$template/.agents/harness/$required" ]] || fail "Template is missing .agents/harness/$required"
done
if [[ "$platform" == shopify ]]; then
  [[ -f "$template/.agents/harness/scaffold.py" ]] || fail 'Shopify scaffolder is missing.'
else
  [[ -f "$template/bin/agency.mjs" && -f "$template/agency.config.json" ]] || fail 'WordPress scaffolder/config is missing.'
fi

# Clients always live inside the agency repo. AGENCY_CLIENTS_DIR_OVERRIDE exists only for the
# automated tests, which must not write into the real clients/ folder.
default_clients_dir="$(dirname -- "$script_dir")/clients"
clients_dir="${AGENCY_CLIENTS_DIR_OVERRIDE:-$default_clients_dir}"
if [[ -n "${AGENCY_CLIENTS_DIR:-}" && "${AGENCY_CLIENTS_DIR%/}" != "$clients_dir" ]]; then
  printf 'Note: ignoring AGENCY_CLIENTS_DIR=%s; clients are always created in %s\n' "$AGENCY_CLIENTS_DIR" "$clients_dir" >&2
fi
destination="$(python3 - "$clients_dir" "$client_id" "$boilerplate_dir" <<'PY'
from pathlib import Path
import sys

requested = Path(sys.argv[1]).expanduser().absolute() / sys.argv[2]
if requested.exists() or requested.is_symlink():
    sys.exit('Destination already exists; refusing to overwrite: ' + str(requested))
target = requested.resolve()
for platform in ['shopify', 'wordpress']:
    template = (Path(sys.argv[3]) / (platform + '-boilerplate')).resolve()
    if target == template or template in target.parents or target in template.parents:
        sys.exit('Client destination must be outside both templates and their ancestors.')
print(target)
PY
)"

temporary_dir=''
cleanup() {
  if [[ -n "$temporary_dir" && -d "$temporary_dir" ]]; then
    rm -rf -- "$temporary_dir"
  fi
}
on_error() {
  local status=$?
  printf '\nClient setup stopped (exit %s).\n' "$status" >&2
  if [[ -e "$destination" ]]; then
    printf 'Partial project retained for inspection: %s\nNo existing client files were replaced.\n' "$destination" >&2
  fi
  exit "$status"
}
trap cleanup EXIT
trap on_error ERR

printf 'Creating %s client: %s\nDestination: %s\n' "$platform" "$company_name" "$destination"
if [[ "$platform" == shopify ]]; then
  python3 "$template/.agents/harness/scaffold.py" --source "$template" --client "$client_id" --out "$destination" --tier "$tier"
else
  temporary_dir="$(mktemp -d "${TMPDIR:-/tmp}/agency-client-config.XXXXXXXX")"
  python3 - "$template" "$temporary_dir/client.json" "$client_id" "$company_name" "$plugin_catalog" "$tier" <<'PY'
import json
from pathlib import Path
import sys

template, output, client_id, name, catalog_json, tier = sys.argv[1:]
plugins = [p for p in json.loads(catalog_json) if p['tier'] == tier]
include = [p['wordpress'] for p in plugins]
config = {
    'name': client_id,
    'extends': str(Path(template) / 'agency.config.json'),
    'tier': tier,
    'include': include,
    'site': {'title': name.strip()},
    'settings': {'core': {'brand_name': name.strip()}, 'seo': {'organization_name': name.strip()}},
    'notes': "New client using the baseline commerce composition plus the " + tier + " agent plugins: " + ", ".join(include) + "; refine scope from context/intake/.",
}
Path(output).write_text(json.dumps(config, indent=2, ensure_ascii=False) + '\n')
PY
  bun "$template/bin/agency.mjs" validate --config "$temporary_dir/client.json"
  bun "$template/bin/agency.mjs" scaffold --config "$temporary_dir/client.json" --out "$destination"
fi

# A client gets one plugin tier, never both. Remove the other tier's leftovers and fail
# loudly if any plugin of the other tier is still present.
python3 - "$destination" "$platform" "$tier" <<'PY'
from pathlib import Path
import shutil
import sys

root, platform, tier = Path(sys.argv[1]), sys.argv[2], sys.argv[3]
premium = ['email-agent-premium', 'whatsapp-agent-premium', 'pinterest-agent-premium']
one_time = ['email-automation', 'whatsapp-automation', 'pinterest-agent']
problems = []
if platform == 'shopify':
    tier_file = root / 'apps/admin/app/features/plugin-dashboard/plugin-tier.ts'
    if 'clientPluginTier = "%s"' % tier not in tier_file.read_text():
        problems.append('plugin-tier.ts is not set to ' + tier)
    app = root / 'apps/admin/app'
    if tier == 'one-time':
        leftovers = sorted(str(p.relative_to(root)) for p in app.rglob('*') if 'premium' in p.name)
        problems += ['premium file left in a one-time client: ' + p for p in leftovers]
    else:
        one_time_only = ['features/email-marketing', 'features/whatsapp-support', 'features/pinterest-agent',
                         'routes/app.email-editor.tsx', 'routes/app.email-automation.tsx',
                         'routes/api.email-automation.worker.tsx', 'routes/app.whatsapp.tsx',
                         'routes/app.pinterest-agent.tsx']
        problems += ['one-time file left in a premium client: apps/admin/app/' + p for p in one_time_only if (app / p).exists()]
    for engine in ['email-engine', 'whatsapp-engine', 'pinterest-engine']:
        if not (app / 'features' / engine).is_dir():
            problems.append('engine missing: apps/admin/app/features/' + engine)
else:
    modules = root / 'modules'
    present = {p.name for p in modules.iterdir() if p.is_dir()} if modules.is_dir() else set()
    selected = premium if tier == 'premium' else one_time
    problems += ['selected module missing: ' + m for m in selected if m not in present]
    other = one_time if tier == 'premium' else premium
    problems += ['%s module in a %s client: %s' % ('one-time' if tier == 'premium' else 'premium', tier, m) for m in other if m in present]
    for engine in ['marketing-data', 'whatsapp-engine', 'pinterest-engine']:
        if engine not in present:
            problems.append('engine module missing: ' + engine)
    if tier == 'one-time':
        # Fallback cleanup; the scaffold already withholds each module's exclusivePaths.
        docs = root / 'docs'
        for doc in ['email-agent-premium.md', 'whatsapp-agent-premium.md']:
            (docs / doc).unlink(missing_ok=True)
        if (docs / 'evidence').is_dir():
            for evidence in (docs / 'evidence').glob('*-agent-premium-*'):
                shutil.rmtree(evidence)
        for vault in root.glob('wordpress-vault/01-Repository/*Agent Premium*.md'):
            vault.unlink()
        readme = root / 'README.md'
        if readme.is_file():
            text = readme.read_text()
            kept = ''.join(l for l in text.splitlines(True) if 'agent-premium' not in l)
            if kept != text:
                readme.write_text(kept)
if problems:
    sys.exit('Plugin tier check failed (' + tier + '):\n  ' + '\n  '.join(problems))
print('Plugin tier check passed: ' + tier + ' plugins only.')
PY

python3 - "$destination" "$company_name" "$platform" "$client_id" "$plugin_catalog" "$tier" <<'PY'
import json
from pathlib import Path
import sys

root = Path(sys.argv[1])
name, platform, client_id = sys.argv[2].strip(), sys.argv[3], sys.argv[4]
catalog = json.loads(sys.argv[5])
tier = sys.argv[6]
plugins = [p for p in catalog if p['tier'] == tier]
context = root / 'context'

def write(relative, text):
    path = context / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    # Even in a new scaffold, unexpected existing content is preserved.
    with path.open('x', encoding='utf-8') as stream:
        stream.write(text)

for relative in [
    'assets/brand/logos', 'assets/brand/fonts', 'assets/brand/images',
    'assets/brand/videos', 'assets/moodboard/references', 'assets/moodboard/wireframes',
    'data/products', 'data/product-template/images', 'data/product-template/mockups',
]:
    folder = context / relative
    folder.mkdir(parents=True, exist_ok=True)
    write(relative + '/.gitkeep', '')

guidelines = (root / '.agents/harness/templates/guidelines.md').read_text()
guidelines = guidelines.replace('- Client/project ID: [stable ID]', '- Client/project ID: ' + client_id)
guidelines = guidelines.replace('- Platform: [Shopify / WordPress]', '- Platform: ' + ('Shopify' if platform == 'shopify' else 'WordPress'))
architecture = 'Hydrogen TypeScript' if platform == 'shopify' else 'Native WordPress / Gutenberg / WooCommerce'
guidelines = guidelines.replace('- Architecture: [Hydrogen TypeScript / native WordPress / separately scoped headless WordPress TypeScript]', '- Architecture: ' + architecture)
guidelines = guidelines.replace('- Original business input: [paths; authoritative answer/version/date]', '- Original business input: context/intake/onboarding.md (fill in the original answers and source/version/date)')
write('intake/guidelines.md', guidelines)

write('intake/onboarding.md', f'''# Business onboarding — {name}

Status: awaiting client answers. This is a blank intake container, not a completed brief.
Client ID: {client_id}
Platform: {platform}

## Original questionnaire and answers

Paste the complete onboarding export here, or place original documents alongside
this file and identify their paths below. Preserve question IDs, unanswered items,
source/version/date and approval status. Do not put account passwords or API keys here.

## Other source documents

List any additional client-provided business/content/policy/catalog sources.

## Confirmed launch scope

Record essentials, later requests, exclusions, budget, deadline and approval owner.
Use Unknown for missing decisions; do not treat every selected service as agreed scope.
''')

write('assets/brand/README.md', '''# Approved client brand assets

Use logos/, fonts/, images/ and videos/. Preserve originals; record ownership,
license, approval and intended use. List missing assets and production instructions
in intake/guidelines.md. Reference screenshots belong in assets/moodboard/.
Product-specific media belongs next to that product's metadata.json under data/products/.
''')
write('assets/moodboard/README.md', '''# Client visual references

Use references/ for inspiration and wireframes/ for hierarchy/layout guidance.
Annotate filenames, original source, primary/supporting role and liked/disliked
qualities in intake/guidelines.md. The agent records exact observations and hashes.
These files are not approved publishable artwork unless rights are established.
''')
write('data/products/README.md', '''# Real catalog input

Create one directory per real product: <product-id>/metadata.json and images/.
The metadata id must match its folder name. Reference media with paths relative
to that product directory, for example images/front.jpg. Use unique SKUs and real
prices, variants and inventory facts. Put generated mockups in a separate subfolder.

Start by copying ../product-template/ to <product-id>/, replacing every placeholder
and supplying its real images. The template itself is outside products/ so the
harness does not treat it as a merchant product. See .agents/harness/schemas/product.schema.json
and .agents/harness/templates/product.metadata.json for the full contract/example.
''')
product = {
    'schema_version': 1,
    'id': 'REPLACE_WITH_PRODUCT_FOLDER_ID',
    'title': 'REPLACE_WITH_PRODUCT_TITLE',
    'description': 'REPLACE_WITH_APPROVED_PRODUCT_DESCRIPTION',
    'type': 'physical',
    'currency': 'REPLACE_WITH_ISO_CURRENCY',
    'categories': [],
    'options': [],
    'variants': [{'id': 'REPLACE_WITH_VARIANT_ID', 'sku': 'REPLACE_WITH_UNIQUE_SKU',
                  'options': {}, 'price': 'REPLACE_WITH_DECIMAL_PRICE'}],
    'media': [{'path': 'images/REPLACE_WITH_IMAGE_FILENAME', 'role': 'primary',
               'alt': 'REPLACE_WITH_ACCURATE_ALT_TEXT', 'kind': 'product-photo'}],
    'provenance': {'source': 'REPLACE_WITH_ACTUAL_SOURCE', 'updated_at': None},
}
write('data/product-template/metadata.json', json.dumps(product, indent=2) + '\n')
write('data/product-template/README.md', '''# Product template — not catalog data

This is valid JSON with intentionally incomplete values. It is not ready to import.
Copy this directory to ../products/<product-id>/ and replace all placeholders.
Use a real ISO currency, decimal-string price and product media. For multiple
variants, declare options and map every variant's option combination explicitly.
Add inventory/shipping/specifications only from real client facts; do not invent them.
''')
plugin_rows = []
for p in plugins:
    detail = 'WordPress module `%s`' % p['wordpress'] if platform == 'wordpress' else 'Shopify route `%s`' % p['shopify_route']
    plugin_rows.append('- %s (`%s`) — %s' % (p['name'], p['id'], detail))
tier_label = 'one-time marketing' if tier == 'one-time' else 'premium'
if tier == 'premium':
    engine_note = (
        'No one-time plugin code is included in this client: no native email flows or\n'
        'editor, no WhatsApp chatbot builder, no Pinterest launch workspace.\n'
    )
else:
    engine_note = 'No premium plugin code is included in this client.\n'
engine_note += (
    '\n## Engines (shared by both tiers, not separate plugins)\n\n'
    'The plugins run on tier-neutral engines: the email/marketing ledger, the WhatsApp\n'
    'connection, webhook, STOP/START handling and inbox, and the Pinterest connection and\n'
    'catalog feed. Their screens open from inside each plugin.\n'
)
write('plugins.md', f'''# Included agent plugins — {name}

Tier: `{tier}` · Platform: `{platform}`

This client starts with the {tier_label} agent plugins. Add further plugins or
remove these as scope changes; record the change here and in context/project.json.

{chr(10).join(plugin_rows)}

{engine_note}
## Activation

- Shopify: the admin app lists only this tier's plugins in the plugin library at
  /app/plugins (`apps/admin/app/features/plugin-dashboard/plugin-tier.ts` holds the
  tier). Add each workspace there. Adding a workspace never enables provider delivery
  or provisions a Premium account.
- WordPress: only this tier's modules are selected in the client's composition. Server
  and dashboard enable gates remain off until the client's configuration and
  acceptance evidence are in place.

Changing tier later means re-scaffolding the client (or a deliberate, reviewed edit);
never add the other tier's plugins by hand.

Do not enable live sending or publishing without the client's configured provider,
credentials and acceptance evidence.
''')

write('README.md', f'''# Client inputs — {name}

Client: `{client_id}` · Platform: `{platform}`

## Fill these three input groups

1. `intake/onboarding.md`: paste the complete original client questionnaire/brief.
2. `assets/moodboard/`: add client reference images and wireframes; annotate their roles.
3. `intake/guidelines.md`: fill design, scope, page/state and asset production guidance.

Add approved brand files to `assets/brand/` and real product JSON/media to
`data/products/<product-id>/`. Use `data/product-template/` as a copyable starting
point; it is deliberately outside the real catalog. Missing items remain explicit
dependencies. This structure contains no real catalog or completed client answers yet.

The agent creates requirements, questions, design/asset plans, build readiness,
tasks and evidence elsewhere in this context folder. Do not prefill approvals or
mark stages passed. Keep this client's inputs in its own repository.

## Start the agent from the client repository root

Read AGENTS.md, .agents/harness/README.md and .agents/harness/THREE-INPUTS.md.
Use ecom-intake to read the original inputs and guidelines, preserve unknowns,
then continue through the existing workflow. Do not scaffold the project again.

## Local setup

The platform scaffolder creates an initial local Git repository. This wrapper then
commits the completed input templates, runner links and client identity, and checks
that the generated project has no uncommitted files before reporting success.
Workspace dependencies are not installed by this wrapper. Run `bun install --frozen-lockfile`
from the project root, then follow its platform setup instructions. WordPress's
scaffolder resolves a client lockfile and may require registry access. This command
does not start Docker, development servers, paid services or deployments.
''')

project_path = context / 'project.json'
project = json.loads(project_path.read_text())
project['display_name'] = name
project['tier'] = tier
project['plugins'] = [{'id': p['id'], 'name': p['name']} for p in plugins]
project_path.write_text(json.dumps(project, indent=2, ensure_ascii=False) + '\n')
PY

# The twelve agency quality-bar exemplars (ART-DIRECTION.md section 2) sit beside the two
# boilerplates. Copy them, hash-checked against the harness manifest, into the client's
# harness so agents and the visual judge can open the images, not just their prose.
python3 - "$boilerplate_dir" "$destination" <<'PY'
import hashlib
import json
from pathlib import Path
import shutil
import sys

source, root = Path(sys.argv[1]), Path(sys.argv[2])
entries = json.loads((root / '.agents/harness/exemplars.json').read_text())['exemplars']
target = root / '.agents/harness/exemplars'
target.mkdir(parents=True, exist_ok=False)
for entry in entries:
    src = source / entry['file']
    if not src.is_file():
        sys.exit('Missing exemplar image: ' + str(src))
    if hashlib.sha256(src.read_bytes()).hexdigest() != entry['sha256']:
        sys.exit('Exemplar image changed; update .agents/harness/exemplars.json deliberately: ' + str(src))
    shutil.copyfile(src, target / entry['file'])
listing = '\n'.join('- `%s`: %s (%s)' % (e['file'], e['brand'], e['sector']) for e in entries)
(target / 'README.md').write_text(f"""# Agency quality-bar exemplars: private study material

These {len(entries)} images are the agency's reference exemplars, annotated in
`.agents/harness/ART-DIRECTION.md` section 2. Open them with your image-viewing tool
before drafting concept directions, and borrow their annotated moves, never their artwork.
`python3 .agents/harness/exemplars.py --check` lists and verifies them; the visual judge
(`packages/verify/visual-judge.mjs`) sends them as its quality-bar block.

They contain third-party brand imagery. They are never published and never copied into
the storefront: not into `public/`, theme `assets/`, the signature layer, `context/media/`
or any design preview. Their logos, illustrations, photographs, copy and packaging
belong to their owners. In the agency monorepo the originals live in `boilerplate/`.

{listing}
""")
PY

if [[ -n "$agent_packages_dir" ]]; then
  # Starter packages: only {email,whatsapp}/*.bundle.json, regular files, JSON objects, size-capped.
  python3 - "$agent_packages_dir" "$destination" <<'PY'
import json
from pathlib import Path
import shutil
import sys

source, root = Path(sys.argv[1]).expanduser(), Path(sys.argv[2])
limits = {'email': 5_000_000, 'whatsapp': 2_000_000}
copied = []
for channel, limit in limits.items():
    folder = source / channel
    if not folder.is_dir() or folder.is_symlink():
        continue
    for bundle in sorted(folder.glob('*.bundle.json')):
        if bundle.is_symlink() or not bundle.is_file():
            sys.exit('Agent package must be a regular file, not a link: ' + str(bundle))
        if bundle.stat().st_size > limit:
            sys.exit('Agent package exceeds %d bytes: %s' % (limit, bundle))
        try:
            value = json.loads(bundle.read_text(encoding='utf-8'))
        except (UnicodeDecodeError, json.JSONDecodeError) as error:
            sys.exit('Agent package is not valid JSON: %s (%s)' % (bundle, error))
        if not isinstance(value, dict):
            sys.exit('Agent package must be a JSON object: ' + str(bundle))
        target = root / 'agent-packages' / channel
        target.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(bundle, target / bundle.name)
        copied.append(channel + '/' + bundle.name)
if not copied:
    sys.exit('No {email,whatsapp}/*.bundle.json files found in ' + str(source))
(root / 'agent-packages' / 'README.md').write_text("""# Starter agent packages

Layout: `agent-packages/{email,whatsapp}/*.bundle.json`, exported by the agency's
email_agent (`export-plugin`) and whatsapp_agent (`export`).

- Shopify: the admin lists these in /app/setup -> Packages as starter packages. One click
  imports a package as a draft; the client reviews it in the visual editor or as raw JSON,
  then publishes it. Nothing is sent until the client publishes and activates.
- WordPress: the email and WhatsApp modules read the same convention.

These files contain workflow copy only. Never add credentials here.
""", encoding='utf-8')
print('Starter agent packages copied: ' + ', '.join(copied))
PY
fi

python3 "$destination/.agents/harness/install_skills.py" --root "$destination" --runner all
python3 "$destination/.agents/harness/cli.py" --root "$destination" validate

# The platform scaffolder commits before these inputs and runner links exist.
# Commit the finished project, then refuse to report success if hooks leave changes.
git -C "$destination" add --all
if ! git -C "$destination" diff --cached --quiet; then
  if git -C "$destination" var GIT_AUTHOR_IDENT >/dev/null 2>&1 &&
     git -C "$destination" var GIT_COMMITTER_IDENT >/dev/null 2>&1; then
    git -C "$destination" commit -m "Complete client setup: $client_id"
  else
    # Match the existing scaffolder's local fallback without changing Git settings.
    git -C "$destination" -c user.name=agency -c user.email=agency@localhost \
      commit -m "Complete client setup: $client_id"
  fi
fi
[[ -z "$(git -C "$destination" status --porcelain=v1 --untracked-files=all)" ]] ||
  fail 'Client setup left uncommitted files. Inspect the retained project before continuing.'

printf '\nClient ready: %s\n' "$destination"
cat <<'TREE'
context/
  README.md
  plugins.md                <- selected agent plugin tier + list
  intake/
    onboarding.md
    guidelines.md
  assets/
    brand/{logos,fonts,images,videos}/
    moodboard/{references,wireframes}/
  data/
    product-template/{metadata.json,images/,mockups/}
    products/                 <- add real product folders here
.agents/harness/exemplars/    <- agency quality-bar images (private study material)
TREE
printf '\nNext: fill context/README.md inputs, then open this client folder in your agent.\n'
printf '  cd %q\n' "$destination"
