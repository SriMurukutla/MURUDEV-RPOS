# RPOS Global ERP - Terminal-Only Modular Development Playbook

Version 1.0 | Designed for independent, copy-paste module development with persistent recovery on external drive `My4tb 1`.

Primary goal: you must be able to start any module in a fresh AI/Codex session, paste only that module segment, and have the AI reconstruct required context from the files on disk instead of from conversation memory.

## 1. Non-negotiable storage and continuity design

- Canonical project root: `/Volumes/My4tb 1/RPOS_ERP`.
- The external HDD contains source code, local Git history, module manifests, database schema fragments, tests, generated project state, and daily resume prompt.
- AI conversation history is never the source of truth; the filesystem and Git are.
- Every module is independently owned and writes only its own files plus generated integration/state files.
- Central integration files are generated from manifests so separate module prompts do not repeatedly patch the same source file.
- No text editor is required. All creation/editing instructions use terminal commands and complete-file writes such as `cat <<'EOF'`.
- Every completed module ends with validation plus a local Git checkpoint and regeneration of `docs/RESUME_PROMPT.md`.

### Canonical terminal entry

```bash
export RPOS_VOLUME="/Volumes/My4tb 1"
export RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP"
[ -d "$RPOS_VOLUME" ] || { echo "ERROR: External drive My4tb 1 is not mounted."; exit 1; }
mkdir -p "$RPOS_ROOT"
cd "$RPOS_ROOT"
printf 'RPOS_ROOT=%s\n' "$RPOS_ROOT"
```

## 2. Why this solves the AI losing context problem

Instead of asking an AI to remember what it built yesterday, RPOS writes a durable machine-readable module manifest and a human-readable project state after every module. A new session first reads those files and Git history, then continues. If an AI response is lost, your source code remains on the external drive. If a new module breaks the project, Git lets you inspect or restore the last working checkpoint.

The three continuity files are:

- `modules/<slug>/module.json` - what that module owns, routes, schema fragments, permissions, dependencies, tests and completion state.
- `docs/CURRENT_PROJECT_STATE.md` - generated complete project snapshot.
- `docs/RESUME_PROMPT.md` - ready-to-copy prompt for a brand-new AI/Codex session.

## 3. Canonical project placement

```text
/Volumes/My4tb 1/RPOS_ERP/
├── apps/
│   ├── web/                    # Next.js/TypeScript ERP and POS UI
│   │   └── src/
│   │       ├── app/erp/        # Real pages by module
│   │       ├── components/     # Shared UI only
│   │       └── generated/      # Generated module/navigation data
│   └── api/                    # NestJS/TypeScript modular API
│       └── src/modules/        # One folder per backend module
├── packages/
│   ├── db/
│   │   └── prisma/
│   │       ├── base.prisma
│   │       ├── fragments/      # One schema fragment per module
│   │       └── schema.prisma   # GENERATED composition
│   └── shared/                 # Shared types/contracts/utilities
├── modules/
│   └── <slug>/module.json      # Module manifest: integration source of truth
├── tools/
│   ├── integrate-modules.mjs
│   ├── update-project-state.mjs
│   └── checkpoint.sh
├── docs/
│   ├── modules/
│   ├── generated/
│   ├── checkpoints/
│   ├── CURRENT_PROJECT_STATE.md
│   └── RESUME_PROMPT.md
├── backups/
├── .git/
└── RPOS_ROOT.txt
```

## 4. One-time external-drive bootstrap

Paste this into Terminal. Any independent module prompt is also instructed to recreate the minimum bootstrap if it does not exist, so this is helpful but not a permanent dependency.

```bash
# Run this once, or let any independent module prompt create it if missing.
export RPOS_VOLUME="/Volumes/My4tb 1"
export RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP"
set -euo pipefail

[ -d "$RPOS_VOLUME" ] || { echo "External drive not mounted: $RPOS_VOLUME"; exit 1; }
mkdir -p "$RPOS_ROOT"
cd "$RPOS_ROOT"

mkdir -p apps/web apps/api packages/db/prisma/fragments packages/shared \
  modules tools docs/checkpoints docs/generated backups

if [ ! -d .git ]; then
  git init
  git branch -M main
fi

cat > .gitignore <<'EOF'
node_modules/
.next/
dist/
coverage/
.env
.env.*
!.env.example
.DS_Store
*.log
backups/runtime/
EOF

cat > RPOS_ROOT.txt <<'EOF'
Canonical project location:
/Volumes/My4tb 1/RPOS_ERP

This file exists so a new AI session never guesses the project path.
EOF

cat > modules/README.md <<'EOF'
Every independently developed RPOS module has a module.json manifest in modules/<slug>/module.json.
Real application source can live under apps/web, apps/api and packages/db, but integration is generated from manifests.
Never manually maintain a second conflicting module list.
EOF

git add -A
git commit -m "bootstrap: establish RPOS external-drive project root" || true

echo "RPOS foundation storage initialized at: $RPOS_ROOT"
```

## 5. Create the automatic module integration tool

This tool scans module manifests. It does not depend on AI conversation memory. It creates the generated module index/navigation data and composes database schema fragments into one schema file.

```bash
cat > tools/integrate-modules.mjs <<'EOF'
import fs from 'node:fs';
import path from 'node:path';

const root = process.env.RPOS_ROOT || process.cwd();
const moduleRoot = path.join(root, 'modules');
const manifests = [];
for (const slug of fs.existsSync(moduleRoot) ? fs.readdirSync(moduleRoot).sort() : []) {
  const file = path.join(moduleRoot, slug, 'module.json');
  if (!fs.existsSync(file)) continue;
  const m = JSON.parse(fs.readFileSync(file, 'utf8'));
  manifests.push(m);
}

// 1) Generated documentation/module index.
const docs = ['# Generated RPOS Module Index',''];
for (const m of manifests) {
  docs.push(`## ${m.displayName || m.slug}`);
  docs.push(`- slug: ${m.slug}`);
  docs.push(`- status: ${m.status}`);
  docs.push(`- routes: ${(m.frontendRoutes||[]).join(', ') || 'none'}`);
  docs.push(`- api source: ${m.apiSource || 'none'}`,'');
}
fs.mkdirSync(path.join(root,'docs','generated'), {recursive:true});
fs.writeFileSync(path.join(root,'docs','generated','MODULE_INDEX.md'), docs.join('\\n'));

// 2) Generated web navigation data. Actual pages stay in their own route folders.
fs.mkdirSync(path.join(root,'apps','web','src','generated'), {recursive:true});
fs.writeFileSync(
  path.join(root,'apps','web','src','generated','modules.generated.json'),
  JSON.stringify(manifests.map(m => ({slug:m.slug,name:m.displayName,routes:m.frontendRoutes||[],status:m.status})), null, 2)
);

// 3) Compose Prisma base + module fragments if they exist.
const prismaDir = path.join(root,'packages','db','prisma');
const base = path.join(prismaDir,'base.prisma');
const target = path.join(prismaDir,'schema.prisma');
if (fs.existsSync(base)) {
  const chunks = [fs.readFileSync(base,'utf8').trim(), ''];
  const seen = new Set();
  for (const m of manifests) {
    for (const rel of (m.prismaFragments||[])) {
      const f = path.join(root, rel);
      if (!fs.existsSync(f) || seen.has(f)) continue;
      chunks.push(`// ===== MODULE: ${m.slug} =====`);
      chunks.push(fs.readFileSync(f,'utf8').trim(), '');
      seen.add(f);
    }
  }
  fs.writeFileSync(target, chunks.join('\\n'));
}

console.log(`Integrated ${manifests.length} module manifest(s).`);
EOF
```

## 6. Create automatic project-state and resume files

```bash
cat > tools/update-project-state.mjs <<'EOF'
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.env.RPOS_ROOT || process.cwd();
const arg = (name, fallback='') => {
  const p = process.argv.find(x => x.startsWith(`--${name}=`));
  return p ? p.slice(name.length + 3) : fallback;
};
const last = arg('last', 'unknown');
const next = arg('next', 'review roadmap');
const safeGit = (...args) => {
  try { return execFileSync('git', args, {cwd: root, encoding:'utf8'}).trim(); }
  catch { return 'unavailable'; }
};
const manifests = [];
const modulesDir = path.join(root, 'modules');
if (fs.existsSync(modulesDir)) {
  for (const slug of fs.readdirSync(modulesDir).sort()) {
    const p = path.join(modulesDir, slug, 'module.json');
    if (!fs.existsSync(p)) continue;
    try { manifests.push(JSON.parse(fs.readFileSync(p, 'utf8'))); }
    catch (e) { manifests.push({slug, status:'INVALID_MANIFEST', error:String(e)}); }
  }
}
const completed = manifests.filter(m => m.status === 'complete').map(m => m.slug);
const partial = manifests.filter(m => m.status !== 'complete').map(m => `${m.slug}:${m.status}`);
const now = new Date().toISOString();
const state = `# RPOS CURRENT PROJECT STATE\n\n`+
`Generated: ${now}\n\n`+
`## Canonical storage\n${root}\n\n`+
`## Git\n- Branch: ${safeGit('branch','--show-current')}\n- Commit: ${safeGit('rev-parse','HEAD')}\n- Status:\n\`\`\`\n${safeGit('status','--short') || '(clean)'}\n\`\`\`\n\n`+
`## Last completed/attempted module\n${last}\n\n`+
`## Completed modules\n${completed.length ? completed.map(x=>'- '+x).join('\\n') : '- none'}\n\n`+
`## Partial / blocked modules\n${partial.length ? partial.map(x=>'- '+x).join('\\n') : '- none'}\n\n`+
`## Next recommended module\n${next}\n\n`+
`## Module manifests\n\`\`\`json\n${JSON.stringify(manifests, null, 2)}\n\`\`\`\n`;
fs.mkdirSync(path.join(root,'docs'), {recursive:true});
fs.writeFileSync(path.join(root,'docs','CURRENT_PROJECT_STATE.md'), state);
const resume = `# COPY EVERYTHING BELOW INTO A NEW AI/CODEX SESSION\n\n`+
`You are continuing the RPOS ERP project. Do not rely on prior chat memory. The disk is the source of truth.\n`+
`Canonical root: ${root}\n\n`+
`First, from terminal, verify the external volume exists, cd to the root, read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, relevant module.json files, git status and recent git log. Do not recreate completed modules. Continue from the next recommended module unless tests show an existing module is broken. Use terminal-only file creation; do not use an editor and do not leave the application dependent on a temporary patch. Run tools/integrate-modules.mjs and tests before completion.\n\n`+
state;
fs.writeFileSync(path.join(root,'docs','RESUME_PROMPT.md'), resume);
console.log(path.join(root,'docs','CURRENT_PROJECT_STATE.md'));
console.log(path.join(root,'docs','RESUME_PROMPT.md'));
EOF

cat > tools/checkpoint.sh <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
ROOT="${RPOS_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}"
MODULE="${1:-unknown}"
NEXT="${2:-review-roadmap}"
cd "$ROOT"

if [ -f tools/integrate-modules.mjs ]; then node tools/integrate-modules.mjs; fi
node tools/update-project-state.mjs --last="$MODULE" --next="$NEXT"

STAMP="$(date +%Y%m%d-%H%M%S)"
mkdir -p docs/checkpoints
cp docs/CURRENT_PROJECT_STATE.md "docs/checkpoints/${STAMP}-${MODULE}.md"

git add -A
if ! git diff --cached --quiet; then
  git commit -m "checkpoint: ${MODULE}"
fi

echo "Checkpoint complete"
echo "Root: $ROOT"
echo "Module: $MODULE"
echo "Commit: $(git rev-parse HEAD 2>/dev/null || echo unavailable)"
echo "Resume file: $ROOT/docs/RESUME_PROMPT.md"
EOF
chmod +x tools/checkpoint.sh
```

## 7. Module manifest contract

Each module must create a manifest. The following is the Company module example. Other modules use the same keys with their own routes, schema fragments and permissions.

```json
{
  "slug": "company",
  "displayName": "Company & Legal Entity Management",
  "version": "0.1.0",
  "status": "complete",
  "frontendRoutes": ["/companies", "/companies/new", "/companies/[id]", "/companies/[id]/edit"],
  "apiModule": "CompanyModule",
  "apiSource": "apps/api/src/modules/company/company.module.ts",
  "prismaFragments": ["packages/db/prisma/fragments/company.prisma"],
  "permissions": ["company.read", "company.create", "company.update", "company.admin"],
  "tests": ["company.service.spec.ts", "company.e2e-spec.ts"],
  "dependencies": ["foundation", "identity"],
  "lastVerified": "GENERATED_BY_CHECKPOINT",
  "notes": "Do not hand-edit generated registries; run integration tool."
}
```

## 8. Universal page implementation standards

### List page

Fetch tenant-scoped records server-side; show search/filter/pagination; include Create action; never expose another tenant's IDs.

### Create page

Validated form; server/API validation repeated; clear errors; submit once; redirect to detail after success; audit creation.

### Detail page

Load by ID + tenant scope; show immutable identifiers, status, related data, actions controlled by permissions.

### Edit page

Preload current record; optimistic UX allowed but server is authoritative; concurrency/version check for critical records.

### Dashboard

Read-only aggregated metrics by default; explicit filters; time zone aware; never calculate financial truth only in browser.

### Operational board

Real-time or polling view for POS/KDS/WMS/dispatch; durable state remains on server; actions idempotent.

### Designer/builder

Save versioned JSON definition; preview separately; publish explicit version; never execute arbitrary user code.

### Settings page

Scoped to tenant/company/location; privilege-protected; record before/after values in audit log.

## 9. Universal copy-paste AI execution contract

Every module segment below includes this contract. It is intentionally repetitive so a single copied segment is self-contained even when used in a brand-new session.

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.
```

## 10. Reference terminal-only sample: Company module

This is a starter/reference sample demonstrating where different pages and backend/schema files are placed using only terminal commands. The production module prompt later in this document tells the coding AI to complete validation, authentication, tests, UI components and API wiring before the module can be marked complete.

```bash
export RPOS_VOLUME="/Volumes/My4tb 1"
export RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP"
set -euo pipefail
cd "$RPOS_ROOT"

mkdir -p \
  modules/company \
  apps/web/src/app/erp/companies/new \
  'apps/web/src/app/erp/companies/[id]/edit' \
  'apps/web/src/app/erp/companies/[id]' \
  apps/web/src/app/erp/companies \
  apps/api/src/modules/company \
  packages/db/prisma/fragments \
  docs/modules/company

cat > modules/company/module.json <<'EOF'
{
  "slug": "company",
  "displayName": "Company & Legal Entity Management",
  "version": "0.1.0",
  "status": "development",
  "frontendRoutes": ["/erp/companies", "/erp/companies/new", "/erp/companies/[id]", "/erp/companies/[id]/edit"],
  "apiModule": "CompanyModule",
  "apiSource": "apps/api/src/modules/company/company.module.ts",
  "prismaFragments": ["packages/db/prisma/fragments/company.prisma"],
  "permissions": ["company.read", "company.create", "company.update", "company.admin"],
  "tests": [],
  "dependencies": ["foundation", "identity"]
}
EOF

cat > packages/db/prisma/fragments/company.prisma <<'EOF'
model Company {
  id           String   @id @default(cuid())
  tenantId     String
  legalName    String
  displayName  String
  countryCode  String
  currencyCode String
  timezone     String
  taxId        String?
  isActive     Boolean  @default(true)
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  @@index([tenantId])
  @@unique([tenantId, legalName])
}
EOF

cat > apps/web/src/app/erp/companies/page.tsx <<'EOF'
export default async function CompaniesPage() {
  // Replace with the project's authenticated server-side API client.
  const companies: Array<{id:string; displayName:string; countryCode:string; isActive:boolean}> = [];
  return (
    <main>
      <div className="flex items-center justify-between">
        <div><h1>Companies</h1><p>Manage legal businesses available to this tenant.</p></div>
        <a href="/erp/companies/new">Create company</a>
      </div>
      <table>
        <thead><tr><th>Name</th><th>Country</th><th>Status</th><th /></tr></thead>
        <tbody>{companies.map(c => <tr key={c.id}><td>{c.displayName}</td><td>{c.countryCode}</td><td>{c.isActive?'Active':'Inactive'}</td><td><a href={`/erp/companies/${c.id}`}>Open</a></td></tr>)}</tbody>
      </table>
    </main>
  );
}
EOF

cat > apps/web/src/app/erp/companies/new/page.tsx <<'EOF'
'use client';
import { useState } from 'react';
export default function NewCompanyPage() {
  const [busy,setBusy] = useState(false);
  async function submit(formData:FormData){
    setBusy(true);
    try {
      const body = Object.fromEntries(formData.entries());
      const r = await fetch('/api/companies',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
      if(!r.ok) throw new Error('Unable to create company');
      const created = await r.json();
      location.href = `/erp/companies/${created.id}`;
    } finally { setBusy(false); }
  }
  return <main><h1>Create company</h1><form action={submit}>
    <label>Legal name<input name="legalName" required /></label>
    <label>Display name<input name="displayName" required /></label>
    <label>Country code<input name="countryCode" maxLength={2} required /></label>
    <label>Currency code<input name="currencyCode" maxLength={3} required /></label>
    <label>Timezone<input name="timezone" required /></label>
    <button disabled={busy}>{busy?'Creating...':'Create company'}</button>
  </form></main>;
}
EOF

cat > 'apps/web/src/app/erp/companies/[id]/page.tsx' <<'EOF'
export default async function CompanyDetailsPage({params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  // Fetch through the authenticated server API; API must enforce tenant access.
  return <main><h1>Company details</h1><p>Company ID: {id}</p><a href={`/erp/companies/${id}/edit`}>Edit</a></main>;
}
EOF

cat > 'apps/web/src/app/erp/companies/[id]/edit/page.tsx' <<'EOF'
export default async function EditCompanyPage({params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  return <main><h1>Edit company</h1><p>Load company {id}, render validated form, submit PATCH through authenticated API.</p></main>;
}
EOF

cat > apps/api/src/modules/company/company.service.ts <<'EOF'
export type TenantContext = { tenantId:string; userId:string };
export type CreateCompanyInput = { legalName:string; displayName:string; countryCode:string; currencyCode:string; timezone:string; taxId?:string };

export class CompanyService {
  constructor(private readonly db:any) {}
  list(ctx:TenantContext){
    return this.db.company.findMany({where:{tenantId:ctx.tenantId},orderBy:{displayName:'asc'}});
  }
  create(ctx:TenantContext,input:CreateCompanyInput){
    return this.db.company.create({data:{...input,tenantId:ctx.tenantId}});
  }
  async get(ctx:TenantContext,id:string){
    const company = await this.db.company.findFirst({where:{id,tenantId:ctx.tenantId}});
    if(!company) throw new Error('Company not found');
    return company;
  }
}
EOF

# A production implementation must add NestJS controller/module/DTO validation,
# authenticated tenant context, tests and real UI components before marking complete.
node tools/integrate-modules.mjs || true
node tools/update-project-state.mjs --last="company:sample-created" --next="finish company production implementation" || true
```

## 11. Module-by-module development roadmap

Recommended order is the numeric order below. However, every prompt is written so it can inspect the disk and create missing minimum prerequisites if you intentionally start a later module first.

### Module 00 - Platform Foundation & Recovery System (`foundation`)

Dependencies/expected context: none; this is the bootstrap.

Frontend pages:

- `Bootstrap / health page`
- `Global ERP shell`
- `Module navigation shell`

Primary database objects:

- `Tenant`
- `ModuleManifest`
- `SystemSetting`

Primary API areas:

- `/api/health`
- `/api/system-info`

Owned placement:

```text
modules/foundation/module.json
apps/web/src/app/erp/foundation/...
apps/api/src/modules/foundation/...
packages/db/prisma/fragments/foundation.prisma
docs/modules/foundation/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 00

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 00
Slug: foundation
Name: Platform Foundation & Recovery System
Expected dependencies: none; this is the bootstrap

OWNED FRONTEND PAGES
- Bootstrap / health page
- Global ERP shell
- Module navigation shell

PRIMARY DATABASE OBJECTS
- Tenant
- ModuleManifest
- SystemSetting

PRIMARY API AREAS
- /api/health
- /api/system-info

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/foundation/module.json. Start status as development.
- Create packages/db/prisma/fragments/foundation.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/foundation/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/foundation/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/foundation/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "foundation" "identity".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 01 - Authentication, Login & Session Security (`identity`)

Dependencies/expected context: foundation.

Frontend pages:

- `Login`
- `Forgot password`
- `MFA verification`
- `My sessions`
- `Access denied`

Primary database objects:

- `User`
- `Session`
- `MfaMethod`
- `LoginEvent`

Primary API areas:

- `/api/auth/login`
- `/api/auth/logout`
- `/api/auth/refresh`
- `/api/auth/mfa`
- `/api/auth/sessions`

Owned placement:

```text
modules/identity/module.json
apps/web/src/app/erp/identity/...
apps/api/src/modules/identity/...
packages/db/prisma/fragments/identity.prisma
docs/modules/identity/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 01

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 01
Slug: identity
Name: Authentication, Login & Session Security
Expected dependencies: foundation

OWNED FRONTEND PAGES
- Login
- Forgot password
- MFA verification
- My sessions
- Access denied

PRIMARY DATABASE OBJECTS
- User
- Session
- MfaMethod
- LoginEvent

PRIMARY API AREAS
- /api/auth/login
- /api/auth/logout
- /api/auth/refresh
- /api/auth/mfa
- /api/auth/sessions

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/identity/module.json. Start status as development.
- Create packages/db/prisma/fragments/identity.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/identity/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/identity/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/identity/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "identity" "company".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 02 - Company & Legal Entity Management (`company`)

Dependencies/expected context: foundation + identity.

Frontend pages:

- `Company list`
- `Create company`
- `Company details`
- `Edit company`
- `Legal entities`
- `Company settings`

Primary database objects:

- `Company`
- `LegalEntity`
- `BusinessRegistration`

Primary API areas:

- `/api/companies`
- `/api/companies/:id`
- `/api/legal-entities`

Owned placement:

```text
modules/company/module.json
apps/web/src/app/erp/company/...
apps/api/src/modules/company/...
packages/db/prisma/fragments/company.prisma
docs/modules/company/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 02

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 02
Slug: company
Name: Company & Legal Entity Management
Expected dependencies: foundation + identity

OWNED FRONTEND PAGES
- Company list
- Create company
- Company details
- Edit company
- Legal entities
- Company settings

PRIMARY DATABASE OBJECTS
- Company
- LegalEntity
- BusinessRegistration

PRIMARY API AREAS
- /api/companies
- /api/companies/:id
- /api/legal-entities

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/company/module.json. Start status as development.
- Create packages/db/prisma/fragments/company.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/company/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/company/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/company/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "company" "locations".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 03 - Stores, Branches, Warehouses & Business Units (`locations`)

Dependencies/expected context: company.

Frontend pages:

- `Location list`
- `Create location`
- `Location details`
- `Warehouses`
- `Departments / cost centers`
- `Store hours`

Primary database objects:

- `Location`
- `Warehouse`
- `Department`
- `CostCenter`
- `BusinessUnit`

Primary API areas:

- `/api/locations`
- `/api/warehouses`
- `/api/departments`
- `/api/cost-centers`

Owned placement:

```text
modules/locations/module.json
apps/web/src/app/erp/locations/...
apps/api/src/modules/locations/...
packages/db/prisma/fragments/locations.prisma
docs/modules/locations/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 03

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 03
Slug: locations
Name: Stores, Branches, Warehouses & Business Units
Expected dependencies: company

OWNED FRONTEND PAGES
- Location list
- Create location
- Location details
- Warehouses
- Departments / cost centers
- Store hours

PRIMARY DATABASE OBJECTS
- Location
- Warehouse
- Department
- CostCenter
- BusinessUnit

PRIMARY API AREAS
- /api/locations
- /api/warehouses
- /api/departments
- /api/cost-centers

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/locations/module.json. Start status as development.
- Create packages/db/prisma/fragments/locations.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/locations/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/locations/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/locations/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "locations" "access-control".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 04 - Users, Employees, Roles & Permissions (`access-control`)

Dependencies/expected context: identity + company.

Frontend pages:

- `Users`
- `Invite user`
- `User details`
- `Roles`
- `Permission matrix`
- `Approval limits`

Primary database objects:

- `Role`
- `Permission`
- `RolePermission`
- `UserRole`
- `ApprovalLimit`

Primary API areas:

- `/api/users`
- `/api/roles`
- `/api/permissions`
- `/api/invitations`

Owned placement:

```text
modules/access-control/module.json
apps/web/src/app/erp/access-control/...
apps/api/src/modules/access-control/...
packages/db/prisma/fragments/access-control.prisma
docs/modules/access-control/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 04

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 04
Slug: access-control
Name: Users, Employees, Roles & Permissions
Expected dependencies: identity + company

OWNED FRONTEND PAGES
- Users
- Invite user
- User details
- Roles
- Permission matrix
- Approval limits

PRIMARY DATABASE OBJECTS
- Role
- Permission
- RolePermission
- UserRole
- ApprovalLimit

PRIMARY API AREAS
- /api/users
- /api/roles
- /api/permissions
- /api/invitations

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/access-control/module.json. Start status as development.
- Create packages/db/prisma/fragments/access-control.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/access-control/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/access-control/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/access-control/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "access-control" "catalog".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 05 - Product, Goods & Services Master (`catalog`)

Dependencies/expected context: company.

Frontend pages:

- `Item list`
- `Create item`
- `Item details`
- `Edit item`
- `Variants`
- `Images / documents`

Primary database objects:

- `Item`
- `ItemVariant`
- `ItemImage`
- `ItemAttribute`

Primary API areas:

- `/api/items`
- `/api/items/:id`
- `/api/variants`

Owned placement:

```text
modules/catalog/module.json
apps/web/src/app/erp/catalog/...
apps/api/src/modules/catalog/...
packages/db/prisma/fragments/catalog.prisma
docs/modules/catalog/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 05

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 05
Slug: catalog
Name: Product, Goods & Services Master
Expected dependencies: company

OWNED FRONTEND PAGES
- Item list
- Create item
- Item details
- Edit item
- Variants
- Images / documents

PRIMARY DATABASE OBJECTS
- Item
- ItemVariant
- ItemImage
- ItemAttribute

PRIMARY API AREAS
- /api/items
- /api/items/:id
- /api/variants

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/catalog/module.json. Start status as development.
- Create packages/db/prisma/fragments/catalog.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/catalog/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/catalog/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/catalog/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "catalog" "catalog-masters".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 06 - Categories, Brands, UOM, SKU & Barcode (`catalog-masters`)

Dependencies/expected context: catalog.

Frontend pages:

- `Categories`
- `Brands`
- `Units of measure`
- `Barcode generator`
- `Label queue`

Primary database objects:

- `Category`
- `Brand`
- `UnitOfMeasure`
- `Barcode`
- `LabelTemplate`

Primary API areas:

- `/api/categories`
- `/api/brands`
- `/api/uom`
- `/api/barcodes`

Owned placement:

```text
modules/catalog-masters/module.json
apps/web/src/app/erp/catalog-masters/...
apps/api/src/modules/catalog-masters/...
packages/db/prisma/fragments/catalog-masters.prisma
docs/modules/catalog-masters/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 06

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 06
Slug: catalog-masters
Name: Categories, Brands, UOM, SKU & Barcode
Expected dependencies: catalog

OWNED FRONTEND PAGES
- Categories
- Brands
- Units of measure
- Barcode generator
- Label queue

PRIMARY DATABASE OBJECTS
- Category
- Brand
- UnitOfMeasure
- Barcode
- LabelTemplate

PRIMARY API AREAS
- /api/categories
- /api/brands
- /api/uom
- /api/barcodes

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/catalog-masters/module.json. Start status as development.
- Create packages/db/prisma/fragments/catalog-masters.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/catalog-masters/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/catalog-masters/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/catalog-masters/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "catalog-masters" "inventory".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 07 - Inventory & Stock Ledger (`inventory`)

Dependencies/expected context: catalog + locations.

Frontend pages:

- `Inventory dashboard`
- `Stock by location`
- `Inventory adjustment`
- `Transfer stock`
- `Cycle count`
- `Lots / serials`
- `Expiry`

Primary database objects:

- `InventoryBalance`
- `InventoryTransaction`
- `StockTransfer`
- `StockCount`
- `Lot`
- `SerialNumber`

Primary API areas:

- `/api/inventory`
- `/api/inventory/adjustments`
- `/api/inventory/transfers`
- `/api/inventory/counts`

Owned placement:

```text
modules/inventory/module.json
apps/web/src/app/erp/inventory/...
apps/api/src/modules/inventory/...
packages/db/prisma/fragments/inventory.prisma
docs/modules/inventory/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 07

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 07
Slug: inventory
Name: Inventory & Stock Ledger
Expected dependencies: catalog + locations

OWNED FRONTEND PAGES
- Inventory dashboard
- Stock by location
- Inventory adjustment
- Transfer stock
- Cycle count
- Lots / serials
- Expiry

PRIMARY DATABASE OBJECTS
- InventoryBalance
- InventoryTransaction
- StockTransfer
- StockCount
- Lot
- SerialNumber

PRIMARY API AREAS
- /api/inventory
- /api/inventory/adjustments
- /api/inventory/transfers
- /api/inventory/counts

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/inventory/module.json. Start status as development.
- Create packages/db/prisma/fragments/inventory.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/inventory/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/inventory/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/inventory/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "inventory" "pricing".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 08 - Pricing, Discounts, Promotions & Loyalty (`pricing`)

Dependencies/expected context: catalog.

Frontend pages:

- `Price lists`
- `Item prices`
- `Discount rules`
- `Promotions`
- `Coupons`
- `Loyalty program`

Primary database objects:

- `PriceList`
- `ItemPrice`
- `DiscountRule`
- `Promotion`
- `Coupon`
- `LoyaltyAccount`

Primary API areas:

- `/api/pricing`
- `/api/promotions`
- `/api/coupons`
- `/api/loyalty`

Owned placement:

```text
modules/pricing/module.json
apps/web/src/app/erp/pricing/...
apps/api/src/modules/pricing/...
packages/db/prisma/fragments/pricing.prisma
docs/modules/pricing/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 08

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 08
Slug: pricing
Name: Pricing, Discounts, Promotions & Loyalty
Expected dependencies: catalog

OWNED FRONTEND PAGES
- Price lists
- Item prices
- Discount rules
- Promotions
- Coupons
- Loyalty program

PRIMARY DATABASE OBJECTS
- PriceList
- ItemPrice
- DiscountRule
- Promotion
- Coupon
- LoyaltyAccount

PRIMARY API AREAS
- /api/pricing
- /api/promotions
- /api/coupons
- /api/loyalty

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/pricing/module.json. Start status as development.
- Create packages/db/prisma/fragments/pricing.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/pricing/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/pricing/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/pricing/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "pricing" "tax".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 09 - Worldwide Tax Configuration & Calculation Adapter (`tax`)

Dependencies/expected context: company + locations + catalog.

Frontend pages:

- `Tax jurisdictions`
- `Tax rates`
- `Tax categories`
- `Exemptions`
- `Tax calculation simulator`

Primary database objects:

- `TaxJurisdiction`
- `TaxRate`
- `TaxCategory`
- `TaxExemption`
- `TaxCalculation`

Primary API areas:

- `/api/tax/config`
- `/api/tax/calculate`
- `/api/tax/exemptions`

Owned placement:

```text
modules/tax/module.json
apps/web/src/app/erp/tax/...
apps/api/src/modules/tax/...
packages/db/prisma/fragments/tax.prisma
docs/modules/tax/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 09

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 09
Slug: tax
Name: Worldwide Tax Configuration & Calculation Adapter
Expected dependencies: company + locations + catalog

OWNED FRONTEND PAGES
- Tax jurisdictions
- Tax rates
- Tax categories
- Exemptions
- Tax calculation simulator

PRIMARY DATABASE OBJECTS
- TaxJurisdiction
- TaxRate
- TaxCategory
- TaxExemption
- TaxCalculation

PRIMARY API AREAS
- /api/tax/config
- /api/tax/calculate
- /api/tax/exemptions

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/tax/module.json. Start status as development.
- Create packages/db/prisma/fragments/tax.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/tax/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/tax/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/tax/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "tax" "register".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 10 - POS Registers, Cash Drawer & Shifts (`register`)

Dependencies/expected context: locations + access-control.

Frontend pages:

- `Registers`
- `Open shift`
- `Active shift`
- `Cash movement`
- `Close shift`
- `X/Z reports`

Primary database objects:

- `Register`
- `RegisterShift`
- `CashMovement`
- `DrawerCount`

Primary API areas:

- `/api/registers`
- `/api/shifts`
- `/api/cash-movements`
- `/api/register-reports`

Owned placement:

```text
modules/register/module.json
apps/web/src/app/erp/register/...
apps/api/src/modules/register/...
packages/db/prisma/fragments/register.prisma
docs/modules/register/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 10

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 10
Slug: register
Name: POS Registers, Cash Drawer & Shifts
Expected dependencies: locations + access-control

OWNED FRONTEND PAGES
- Registers
- Open shift
- Active shift
- Cash movement
- Close shift
- X/Z reports

PRIMARY DATABASE OBJECTS
- Register
- RegisterShift
- CashMovement
- DrawerCount

PRIMARY API AREAS
- /api/registers
- /api/shifts
- /api/cash-movements
- /api/register-reports

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/register/module.json. Start status as development.
- Create packages/db/prisma/fragments/register.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/register/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/register/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/register/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "register" "pos".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 11 - Point of Sale (`pos`)

Dependencies/expected context: catalog + inventory + pricing + tax + register.

Frontend pages:

- `POS sell screen`
- `Item search`
- `Cart / checkout`
- `Hold / resume sale`
- `Return / exchange`
- `Receipt result`

Primary database objects:

- `PosTransaction`
- `PosLine`
- `HeldCart`

Primary API areas:

- `/api/pos/checkout`
- `/api/pos/hold`
- `/api/pos/resume`
- `/api/pos/returns`

Owned placement:

```text
modules/pos/module.json
apps/web/src/app/erp/pos/...
apps/api/src/modules/pos/...
packages/db/prisma/fragments/pos.prisma
docs/modules/pos/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 11

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 11
Slug: pos
Name: Point of Sale
Expected dependencies: catalog + inventory + pricing + tax + register

OWNED FRONTEND PAGES
- POS sell screen
- Item search
- Cart / checkout
- Hold / resume sale
- Return / exchange
- Receipt result

PRIMARY DATABASE OBJECTS
- PosTransaction
- PosLine
- HeldCart

PRIMARY API AREAS
- /api/pos/checkout
- /api/pos/hold
- /api/pos/resume
- /api/pos/returns

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/pos/module.json. Start status as development.
- Create packages/db/prisma/fragments/pos.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/pos/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/pos/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/pos/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "pos" "customers".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 12 - Customer CRM (`customers`)

Dependencies/expected context: company.

Frontend pages:

- `Customer list`
- `Create customer`
- `Customer 360`
- `Addresses`
- `Customer balance`
- `Purchase history`

Primary database objects:

- `Customer`
- `CustomerAddress`
- `CustomerNote`
- `CustomerPreference`

Primary API areas:

- `/api/customers`
- `/api/customers/:id/history`
- `/api/customers/:id/balance`

Owned placement:

```text
modules/customers/module.json
apps/web/src/app/erp/customers/...
apps/api/src/modules/customers/...
packages/db/prisma/fragments/customers.prisma
docs/modules/customers/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 12

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 12
Slug: customers
Name: Customer CRM
Expected dependencies: company

OWNED FRONTEND PAGES
- Customer list
- Create customer
- Customer 360
- Addresses
- Customer balance
- Purchase history

PRIMARY DATABASE OBJECTS
- Customer
- CustomerAddress
- CustomerNote
- CustomerPreference

PRIMARY API AREAS
- /api/customers
- /api/customers/:id/history
- /api/customers/:id/balance

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/customers/module.json. Start status as development.
- Create packages/db/prisma/fragments/customers.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/customers/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/customers/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/customers/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "customers" "sales".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 13 - Quotes, Sales Orders, Fulfillment & Invoicing (`sales`)

Dependencies/expected context: customers + catalog + inventory + pricing + tax.

Frontend pages:

- `Quotes`
- `Create quote`
- `Sales orders`
- `Order details`
- `Fulfillment`
- `Invoices`
- `Credit notes`

Primary database objects:

- `Quote`
- `SalesOrder`
- `SalesOrderLine`
- `Fulfillment`
- `Invoice`
- `CreditNote`

Primary API areas:

- `/api/quotes`
- `/api/sales-orders`
- `/api/fulfillments`
- `/api/invoices`

Owned placement:

```text
modules/sales/module.json
apps/web/src/app/erp/sales/...
apps/api/src/modules/sales/...
packages/db/prisma/fragments/sales.prisma
docs/modules/sales/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 13

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 13
Slug: sales
Name: Quotes, Sales Orders, Fulfillment & Invoicing
Expected dependencies: customers + catalog + inventory + pricing + tax

OWNED FRONTEND PAGES
- Quotes
- Create quote
- Sales orders
- Order details
- Fulfillment
- Invoices
- Credit notes

PRIMARY DATABASE OBJECTS
- Quote
- SalesOrder
- SalesOrderLine
- Fulfillment
- Invoice
- CreditNote

PRIMARY API AREAS
- /api/quotes
- /api/sales-orders
- /api/fulfillments
- /api/invoices

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/sales/module.json. Start status as development.
- Create packages/db/prisma/fragments/sales.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/sales/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/sales/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/sales/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "sales" "payments".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 14 - Payments, Payment Links, Refunds & Reconciliation (`payments`)

Dependencies/expected context: sales + pos.

Frontend pages:

- `Payments`
- `Payment details`
- `Create payment link`
- `Refunds`
- `Reconciliation`
- `Payment provider settings`

Primary database objects:

- `Payment`
- `PaymentAttempt`
- `PaymentLink`
- `Refund`
- `PaymentReconciliation`

Primary API areas:

- `/api/payments`
- `/api/payment-links`
- `/api/refunds`
- `/api/payment-reconciliation`

Owned placement:

```text
modules/payments/module.json
apps/web/src/app/erp/payments/...
apps/api/src/modules/payments/...
packages/db/prisma/fragments/payments.prisma
docs/modules/payments/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 14

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 14
Slug: payments
Name: Payments, Payment Links, Refunds & Reconciliation
Expected dependencies: sales + pos

OWNED FRONTEND PAGES
- Payments
- Payment details
- Create payment link
- Refunds
- Reconciliation
- Payment provider settings

PRIMARY DATABASE OBJECTS
- Payment
- PaymentAttempt
- PaymentLink
- Refund
- PaymentReconciliation

PRIMARY API AREAS
- /api/payments
- /api/payment-links
- /api/refunds
- /api/payment-reconciliation

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/payments/module.json. Start status as development.
- Create packages/db/prisma/fragments/payments.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/payments/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/payments/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/payments/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "payments" "documents".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 15 - Receipt, Bill, Invoice & Document Designer (`documents`)

Dependencies/expected context: sales + pos.

Frontend pages:

- `Template list`
- `Template editor`
- `Receipt preview`
- `Invoice preview`
- `Print queue`
- `Email / PDF delivery`

Primary database objects:

- `DocumentTemplate`
- `DocumentField`
- `GeneratedDocument`
- `PrintJob`

Primary API areas:

- `/api/document-templates`
- `/api/documents/render`
- `/api/print-jobs`

Owned placement:

```text
modules/documents/module.json
apps/web/src/app/erp/documents/...
apps/api/src/modules/documents/...
packages/db/prisma/fragments/documents.prisma
docs/modules/documents/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 15

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 15
Slug: documents
Name: Receipt, Bill, Invoice & Document Designer
Expected dependencies: sales + pos

OWNED FRONTEND PAGES
- Template list
- Template editor
- Receipt preview
- Invoice preview
- Print queue
- Email / PDF delivery

PRIMARY DATABASE OBJECTS
- DocumentTemplate
- DocumentField
- GeneratedDocument
- PrintJob

PRIMARY API AREAS
- /api/document-templates
- /api/documents/render
- /api/print-jobs

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/documents/module.json. Start status as development.
- Create packages/db/prisma/fragments/documents.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/documents/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/documents/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/documents/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "documents" "suppliers".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 16 - Supplier / Vendor Management (`suppliers`)

Dependencies/expected context: company + catalog.

Frontend pages:

- `Supplier list`
- `Create supplier`
- `Supplier 360`
- `Supplier items`
- `Contracts`
- `Performance`

Primary database objects:

- `Supplier`
- `SupplierAddress`
- `SupplierItem`
- `SupplierContract`
- `SupplierScore`

Primary API areas:

- `/api/suppliers`
- `/api/supplier-items`
- `/api/supplier-performance`

Owned placement:

```text
modules/suppliers/module.json
apps/web/src/app/erp/suppliers/...
apps/api/src/modules/suppliers/...
packages/db/prisma/fragments/suppliers.prisma
docs/modules/suppliers/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 16

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 16
Slug: suppliers
Name: Supplier / Vendor Management
Expected dependencies: company + catalog

OWNED FRONTEND PAGES
- Supplier list
- Create supplier
- Supplier 360
- Supplier items
- Contracts
- Performance

PRIMARY DATABASE OBJECTS
- Supplier
- SupplierAddress
- SupplierItem
- SupplierContract
- SupplierScore

PRIMARY API AREAS
- /api/suppliers
- /api/supplier-items
- /api/supplier-performance

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/suppliers/module.json. Start status as development.
- Create packages/db/prisma/fragments/suppliers.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/suppliers/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/suppliers/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/suppliers/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "suppliers" "procurement".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 17 - Procurement, RFQ, Purchase Orders & Goods Receipt (`procurement`)

Dependencies/expected context: suppliers + inventory.

Frontend pages:

- `Purchase requests`
- `RFQs`
- `Quote comparison`
- `Purchase orders`
- `PO details`
- `Goods receipt`
- `Three-way match`

Primary database objects:

- `PurchaseRequest`
- `RFQ`
- `SupplierQuote`
- `PurchaseOrder`
- `PurchaseOrderLine`
- `GoodsReceipt`
- `MatchResult`

Primary API areas:

- `/api/purchase-requests`
- `/api/rfqs`
- `/api/purchase-orders`
- `/api/goods-receipts`
- `/api/three-way-match`

Owned placement:

```text
modules/procurement/module.json
apps/web/src/app/erp/procurement/...
apps/api/src/modules/procurement/...
packages/db/prisma/fragments/procurement.prisma
docs/modules/procurement/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 17

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 17
Slug: procurement
Name: Procurement, RFQ, Purchase Orders & Goods Receipt
Expected dependencies: suppliers + inventory

OWNED FRONTEND PAGES
- Purchase requests
- RFQs
- Quote comparison
- Purchase orders
- PO details
- Goods receipt
- Three-way match

PRIMARY DATABASE OBJECTS
- PurchaseRequest
- RFQ
- SupplierQuote
- PurchaseOrder
- PurchaseOrderLine
- GoodsReceipt
- MatchResult

PRIMARY API AREAS
- /api/purchase-requests
- /api/rfqs
- /api/purchase-orders
- /api/goods-receipts
- /api/three-way-match

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/procurement/module.json. Start status as development.
- Create packages/db/prisma/fragments/procurement.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/procurement/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/procurement/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/procurement/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "procurement" "accounting".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 18 - Accounting & Finance (`accounting`)

Dependencies/expected context: sales + procurement + payments.

Frontend pages:

- `Finance dashboard`
- `Chart of accounts`
- `Journal entries`
- `Accounts receivable`
- `Accounts payable`
- `Bank reconciliation`
- `Financial statements`

Primary database objects:

- `Account`
- `Journal`
- `JournalEntry`
- `LedgerEntry`
- `BankAccount`
- `BankTransaction`
- `FiscalPeriod`

Primary API areas:

- `/api/accounts`
- `/api/journals`
- `/api/ledger`
- `/api/bank-reconciliation`
- `/api/financial-reports`

Owned placement:

```text
modules/accounting/module.json
apps/web/src/app/erp/accounting/...
apps/api/src/modules/accounting/...
packages/db/prisma/fragments/accounting.prisma
docs/modules/accounting/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 18

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 18
Slug: accounting
Name: Accounting & Finance
Expected dependencies: sales + procurement + payments

OWNED FRONTEND PAGES
- Finance dashboard
- Chart of accounts
- Journal entries
- Accounts receivable
- Accounts payable
- Bank reconciliation
- Financial statements

PRIMARY DATABASE OBJECTS
- Account
- Journal
- JournalEntry
- LedgerEntry
- BankAccount
- BankTransaction
- FiscalPeriod

PRIMARY API AREAS
- /api/accounts
- /api/journals
- /api/ledger
- /api/bank-reconciliation
- /api/financial-reports

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/accounting/module.json. Start status as development.
- Create packages/db/prisma/fragments/accounting.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/accounting/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/accounting/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/accounting/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "accounting" "expenses".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 19 - Expense & Reimbursement Management (`expenses`)

Dependencies/expected context: accounting + access-control.

Frontend pages:

- `Expenses`
- `New expense`
- `Receipt capture`
- `Reimbursements`
- `Expense approvals`
- `Expense reports`

Primary database objects:

- `Expense`
- `ExpenseReceipt`
- `ExpenseCategory`
- `Reimbursement`

Primary API areas:

- `/api/expenses`
- `/api/reimbursements`
- `/api/expense-approvals`

Owned placement:

```text
modules/expenses/module.json
apps/web/src/app/erp/expenses/...
apps/api/src/modules/expenses/...
packages/db/prisma/fragments/expenses.prisma
docs/modules/expenses/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 19

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 19
Slug: expenses
Name: Expense & Reimbursement Management
Expected dependencies: accounting + access-control

OWNED FRONTEND PAGES
- Expenses
- New expense
- Receipt capture
- Reimbursements
- Expense approvals
- Expense reports

PRIMARY DATABASE OBJECTS
- Expense
- ExpenseReceipt
- ExpenseCategory
- Reimbursement

PRIMARY API AREAS
- /api/expenses
- /api/reimbursements
- /api/expense-approvals

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/expenses/module.json. Start status as development.
- Create packages/db/prisma/fragments/expenses.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/expenses/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/expenses/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/expenses/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "expenses" "workforce".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 20 - Employees, Scheduling, Attendance & Time (`workforce`)

Dependencies/expected context: access-control + locations.

Frontend pages:

- `Employees`
- `Employee details`
- `Schedule board`
- `Clock in/out`
- `Timesheets`
- `Leave`
- `Attendance`

Primary database objects:

- `Employee`
- `Shift`
- `TimeEntry`
- `LeaveRequest`
- `AttendanceEvent`

Primary API areas:

- `/api/employees`
- `/api/schedules`
- `/api/time-entries`
- `/api/leave`

Owned placement:

```text
modules/workforce/module.json
apps/web/src/app/erp/workforce/...
apps/api/src/modules/workforce/...
packages/db/prisma/fragments/workforce.prisma
docs/modules/workforce/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 20

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 20
Slug: workforce
Name: Employees, Scheduling, Attendance & Time
Expected dependencies: access-control + locations

OWNED FRONTEND PAGES
- Employees
- Employee details
- Schedule board
- Clock in/out
- Timesheets
- Leave
- Attendance

PRIMARY DATABASE OBJECTS
- Employee
- Shift
- TimeEntry
- LeaveRequest
- AttendanceEvent

PRIMARY API AREAS
- /api/employees
- /api/schedules
- /api/time-entries
- /api/leave

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/workforce/module.json. Start status as development.
- Create packages/db/prisma/fragments/workforce.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/workforce/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/workforce/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/workforce/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "workforce" "wms".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 21 - Warehouse Management System (`wms`)

Dependencies/expected context: inventory + locations + procurement + sales.

Frontend pages:

- `Receiving`
- `Put-away`
- `Bin map`
- `Pick list`
- `Packing`
- `Shipping`
- `Warehouse tasks`

Primary database objects:

- `Bin`
- `WarehouseTask`
- `PickWave`
- `PackJob`
- `Shipment`

Primary API areas:

- `/api/wms/receive`
- `/api/wms/putaway`
- `/api/wms/pick`
- `/api/wms/pack`
- `/api/shipments`

Owned placement:

```text
modules/wms/module.json
apps/web/src/app/erp/wms/...
apps/api/src/modules/wms/...
packages/db/prisma/fragments/wms.prisma
docs/modules/wms/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 21

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 21
Slug: wms
Name: Warehouse Management System
Expected dependencies: inventory + locations + procurement + sales

OWNED FRONTEND PAGES
- Receiving
- Put-away
- Bin map
- Pick list
- Packing
- Shipping
- Warehouse tasks

PRIMARY DATABASE OBJECTS
- Bin
- WarehouseTask
- PickWave
- PackJob
- Shipment

PRIMARY API AREAS
- /api/wms/receive
- /api/wms/putaway
- /api/wms/pick
- /api/wms/pack
- /api/shipments

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/wms/module.json. Start status as development.
- Create packages/db/prisma/fragments/wms.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/wms/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/wms/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/wms/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "wms" "restaurant".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 22 - Restaurant Industry Pack (`restaurant`)

Dependencies/expected context: pos + catalog + inventory.

Frontend pages:

- `Table map`
- `Kitchen display`
- `Menu modifiers`
- `Recipe / ingredients`
- `Dine-in order`
- `Takeout / delivery`
- `Reservations`

Primary database objects:

- `DiningTable`
- `KitchenTicket`
- `MenuModifier`
- `Recipe`
- `Reservation`

Primary API areas:

- `/api/restaurant/tables`
- `/api/kitchen/tickets`
- `/api/recipes`
- `/api/reservations`

Owned placement:

```text
modules/restaurant/module.json
apps/web/src/app/erp/restaurant/...
apps/api/src/modules/restaurant/...
packages/db/prisma/fragments/restaurant.prisma
docs/modules/restaurant/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 22

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 22
Slug: restaurant
Name: Restaurant Industry Pack
Expected dependencies: pos + catalog + inventory

OWNED FRONTEND PAGES
- Table map
- Kitchen display
- Menu modifiers
- Recipe / ingredients
- Dine-in order
- Takeout / delivery
- Reservations

PRIMARY DATABASE OBJECTS
- DiningTable
- KitchenTicket
- MenuModifier
- Recipe
- Reservation

PRIMARY API AREAS
- /api/restaurant/tables
- /api/kitchen/tickets
- /api/recipes
- /api/reservations

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/restaurant/module.json. Start status as development.
- Create packages/db/prisma/fragments/restaurant.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/restaurant/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/restaurant/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/restaurant/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "restaurant" "grocery".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 23 - Grocery / Convenience Store Industry Pack (`grocery`)

Dependencies/expected context: pos + inventory + catalog-masters.

Frontend pages:

- `PLU setup`
- `Weighted items`
- `Age verification rules`
- `Expiry watch`
- `Shelf label batch`
- `Vendor replenishment`

Primary database objects:

- `Plu`
- `WeightedBarcodeRule`
- `AgeRestriction`
- `ShelfLabelBatch`

Primary API areas:

- `/api/grocery/plu`
- `/api/grocery/age-rules`
- `/api/grocery/replenishment`

Owned placement:

```text
modules/grocery/module.json
apps/web/src/app/erp/grocery/...
apps/api/src/modules/grocery/...
packages/db/prisma/fragments/grocery.prisma
docs/modules/grocery/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 23

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 23
Slug: grocery
Name: Grocery / Convenience Store Industry Pack
Expected dependencies: pos + inventory + catalog-masters

OWNED FRONTEND PAGES
- PLU setup
- Weighted items
- Age verification rules
- Expiry watch
- Shelf label batch
- Vendor replenishment

PRIMARY DATABASE OBJECTS
- Plu
- WeightedBarcodeRule
- AgeRestriction
- ShelfLabelBatch

PRIMARY API AREAS
- /api/grocery/plu
- /api/grocery/age-rules
- /api/grocery/replenishment

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/grocery/module.json. Start status as development.
- Create packages/db/prisma/fragments/grocery.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/grocery/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/grocery/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/grocery/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "grocery" "manufacturing".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 24 - Manufacturing / MRP Industry Pack (`manufacturing`)

Dependencies/expected context: inventory + catalog + procurement.

Frontend pages:

- `BOMs`
- `Work centers`
- `Routings`
- `Production orders`
- `Material planning`
- `Production reporting`
- `Scrap / rework`

Primary database objects:

- `BillOfMaterial`
- `BomLine`
- `WorkCenter`
- `Routing`
- `ProductionOrder`
- `MaterialRequirement`
- `ProductionEvent`

Primary API areas:

- `/api/mrp/boms`
- `/api/mrp/work-centers`
- `/api/mrp/production-orders`
- `/api/mrp/plan`

Owned placement:

```text
modules/manufacturing/module.json
apps/web/src/app/erp/manufacturing/...
apps/api/src/modules/manufacturing/...
packages/db/prisma/fragments/manufacturing.prisma
docs/modules/manufacturing/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 24

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 24
Slug: manufacturing
Name: Manufacturing / MRP Industry Pack
Expected dependencies: inventory + catalog + procurement

OWNED FRONTEND PAGES
- BOMs
- Work centers
- Routings
- Production orders
- Material planning
- Production reporting
- Scrap / rework

PRIMARY DATABASE OBJECTS
- BillOfMaterial
- BomLine
- WorkCenter
- Routing
- ProductionOrder
- MaterialRequirement
- ProductionEvent

PRIMARY API AREAS
- /api/mrp/boms
- /api/mrp/work-centers
- /api/mrp/production-orders
- /api/mrp/plan

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/manufacturing/module.json. Start status as development.
- Create packages/db/prisma/fragments/manufacturing.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/manufacturing/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/manufacturing/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/manufacturing/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "manufacturing" "services".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 25 - Service Business / Work Order Pack (`services`)

Dependencies/expected context: customers + sales + workforce.

Frontend pages:

- `Appointments`
- `Work orders`
- `Technician board`
- `Estimate`
- `Service history`
- `Customer signature`

Primary database objects:

- `Appointment`
- `WorkOrder`
- `WorkOrderLine`
- `TechnicianAssignment`
- `ServiceSignature`

Primary API areas:

- `/api/appointments`
- `/api/work-orders`
- `/api/technician-board`

Owned placement:

```text
modules/services/module.json
apps/web/src/app/erp/services/...
apps/api/src/modules/services/...
packages/db/prisma/fragments/services.prisma
docs/modules/services/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 25

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 25
Slug: services
Name: Service Business / Work Order Pack
Expected dependencies: customers + sales + workforce

OWNED FRONTEND PAGES
- Appointments
- Work orders
- Technician board
- Estimate
- Service history
- Customer signature

PRIMARY DATABASE OBJECTS
- Appointment
- WorkOrder
- WorkOrderLine
- TechnicianAssignment
- ServiceSignature

PRIMARY API AREAS
- /api/appointments
- /api/work-orders
- /api/technician-board

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/services/module.json. Start status as development.
- Create packages/db/prisma/fragments/services.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/services/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/services/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/services/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "services" "oms".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 26 - Omnichannel Order Management (`oms`)

Dependencies/expected context: sales + locations.

Frontend pages:

- `Order inbox`
- `Channel orders`
- `Routing rules`
- `Backorders`
- `Store pickup`
- `Order exceptions`

Primary database objects:

- `Channel`
- `ChannelOrder`
- `OrderRoutingRule`
- `OrderException`

Primary API areas:

- `/api/oms/orders`
- `/api/oms/routing`
- `/api/oms/exceptions`

Owned placement:

```text
modules/oms/module.json
apps/web/src/app/erp/oms/...
apps/api/src/modules/oms/...
packages/db/prisma/fragments/oms.prisma
docs/modules/oms/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 26

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 26
Slug: oms
Name: Omnichannel Order Management
Expected dependencies: sales + locations

OWNED FRONTEND PAGES
- Order inbox
- Channel orders
- Routing rules
- Backorders
- Store pickup
- Order exceptions

PRIMARY DATABASE OBJECTS
- Channel
- ChannelOrder
- OrderRoutingRule
- OrderException

PRIMARY API AREAS
- /api/oms/orders
- /api/oms/routing
- /api/oms/exceptions

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/oms/module.json. Start status as development.
- Create packages/db/prisma/fragments/oms.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/oms/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/oms/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/oms/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "oms" "ecommerce".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 27 - Ecommerce & Marketplace Integrations (`ecommerce`)

Dependencies/expected context: oms + catalog + inventory.

Frontend pages:

- `Channels`
- `Connect store`
- `Product sync`
- `Inventory sync`
- `Order sync`
- `Integration logs`

Primary database objects:

- `CommerceConnection`
- `SyncJob`
- `ExternalProductMap`
- `ExternalOrderMap`

Primary API areas:

- `/api/commerce/connections`
- `/api/commerce/sync`
- `/api/commerce/logs`

Owned placement:

```text
modules/ecommerce/module.json
apps/web/src/app/erp/ecommerce/...
apps/api/src/modules/ecommerce/...
packages/db/prisma/fragments/ecommerce.prisma
docs/modules/ecommerce/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 27

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 27
Slug: ecommerce
Name: Ecommerce & Marketplace Integrations
Expected dependencies: oms + catalog + inventory

OWNED FRONTEND PAGES
- Channels
- Connect store
- Product sync
- Inventory sync
- Order sync
- Integration logs

PRIMARY DATABASE OBJECTS
- CommerceConnection
- SyncJob
- ExternalProductMap
- ExternalOrderMap

PRIMARY API AREAS
- /api/commerce/connections
- /api/commerce/sync
- /api/commerce/logs

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/ecommerce/module.json. Start status as development.
- Create packages/db/prisma/fragments/ecommerce.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/ecommerce/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/ecommerce/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/ecommerce/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "ecommerce" "logistics".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 28 - Delivery, Dispatch & Logistics (`logistics`)

Dependencies/expected context: sales + workforce.

Frontend pages:

- `Deliveries`
- `Dispatch board`
- `Drivers`
- `Routes`
- `Delivery details`
- `Proof of delivery`

Primary database objects:

- `Delivery`
- `Driver`
- `Route`
- `RouteStop`
- `ProofOfDelivery`

Primary API areas:

- `/api/deliveries`
- `/api/dispatch`
- `/api/routes`
- `/api/proof-of-delivery`

Owned placement:

```text
modules/logistics/module.json
apps/web/src/app/erp/logistics/...
apps/api/src/modules/logistics/...
packages/db/prisma/fragments/logistics.prisma
docs/modules/logistics/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 28

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 28
Slug: logistics
Name: Delivery, Dispatch & Logistics
Expected dependencies: sales + workforce

OWNED FRONTEND PAGES
- Deliveries
- Dispatch board
- Drivers
- Routes
- Delivery details
- Proof of delivery

PRIMARY DATABASE OBJECTS
- Delivery
- Driver
- Route
- RouteStop
- ProofOfDelivery

PRIMARY API AREAS
- /api/deliveries
- /api/dispatch
- /api/routes
- /api/proof-of-delivery

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/logistics/module.json. Start status as development.
- Create packages/db/prisma/fragments/logistics.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/logistics/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/logistics/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/logistics/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "logistics" "assets".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 29 - Asset & Maintenance Management (`assets`)

Dependencies/expected context: accounting + workforce.

Frontend pages:

- `Assets`
- `Asset details`
- `Maintenance schedule`
- `Maintenance work order`
- `Warranty`
- `Depreciation link`

Primary database objects:

- `Asset`
- `MaintenancePlan`
- `MaintenanceWorkOrder`
- `Warranty`

Primary API areas:

- `/api/assets`
- `/api/maintenance-plans`
- `/api/maintenance-work-orders`

Owned placement:

```text
modules/assets/module.json
apps/web/src/app/erp/assets/...
apps/api/src/modules/assets/...
packages/db/prisma/fragments/assets.prisma
docs/modules/assets/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 29

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 29
Slug: assets
Name: Asset & Maintenance Management
Expected dependencies: accounting + workforce

OWNED FRONTEND PAGES
- Assets
- Asset details
- Maintenance schedule
- Maintenance work order
- Warranty
- Depreciation link

PRIMARY DATABASE OBJECTS
- Asset
- MaintenancePlan
- MaintenanceWorkOrder
- Warranty

PRIMARY API AREAS
- /api/assets
- /api/maintenance-plans
- /api/maintenance-work-orders

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/assets/module.json. Start status as development.
- Create packages/db/prisma/fragments/assets.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/assets/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/assets/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/assets/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "assets" "quality".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 30 - Quality, Inspection, Recall & Corrective Action (`quality`)

Dependencies/expected context: inventory + suppliers + manufacturing.

Frontend pages:

- `Inspections`
- `Inspection template`
- `Failed inspections`
- `Corrective actions`
- `Lot holds`
- `Recall management`

Primary database objects:

- `Inspection`
- `InspectionResult`
- `CorrectiveAction`
- `InventoryHold`
- `Recall`

Primary API areas:

- `/api/quality/inspections`
- `/api/quality/corrective-actions`
- `/api/quality/recalls`

Owned placement:

```text
modules/quality/module.json
apps/web/src/app/erp/quality/...
apps/api/src/modules/quality/...
packages/db/prisma/fragments/quality.prisma
docs/modules/quality/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 30

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 30
Slug: quality
Name: Quality, Inspection, Recall & Corrective Action
Expected dependencies: inventory + suppliers + manufacturing

OWNED FRONTEND PAGES
- Inspections
- Inspection template
- Failed inspections
- Corrective actions
- Lot holds
- Recall management

PRIMARY DATABASE OBJECTS
- Inspection
- InspectionResult
- CorrectiveAction
- InventoryHold
- Recall

PRIMARY API AREAS
- /api/quality/inspections
- /api/quality/corrective-actions
- /api/quality/recalls

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/quality/module.json. Start status as development.
- Create packages/db/prisma/fragments/quality.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/quality/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/quality/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/quality/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "quality" "returns".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 31 - Returns, Exchanges, RMA & Warranty Claims (`returns`)

Dependencies/expected context: sales + inventory + suppliers + payments.

Frontend pages:

- `Returns`
- `Create return`
- `RMA details`
- `Exchange`
- `Vendor return`
- `Warranty claim`

Primary database objects:

- `Return`
- `ReturnLine`
- `Rma`
- `VendorReturn`
- `WarrantyClaim`

Primary API areas:

- `/api/returns`
- `/api/rma`
- `/api/vendor-returns`
- `/api/warranty-claims`

Owned placement:

```text
modules/returns/module.json
apps/web/src/app/erp/returns/...
apps/api/src/modules/returns/...
packages/db/prisma/fragments/returns.prisma
docs/modules/returns/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 31

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 31
Slug: returns
Name: Returns, Exchanges, RMA & Warranty Claims
Expected dependencies: sales + inventory + suppliers + payments

OWNED FRONTEND PAGES
- Returns
- Create return
- RMA details
- Exchange
- Vendor return
- Warranty claim

PRIMARY DATABASE OBJECTS
- Return
- ReturnLine
- Rma
- VendorReturn
- WarrantyClaim

PRIMARY API AREAS
- /api/returns
- /api/rma
- /api/vendor-returns
- /api/warranty-claims

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/returns/module.json. Start status as development.
- Create packages/db/prisma/fragments/returns.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/returns/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/returns/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/returns/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "returns" "notifications".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 32 - Notifications & Communication Hub (`notifications`)

Dependencies/expected context: identity.

Frontend pages:

- `Notification center`
- `Templates`
- `Rules`
- `Delivery history`
- `User preferences`

Primary database objects:

- `Notification`
- `NotificationTemplate`
- `NotificationRule`
- `DeliveryAttempt`

Primary API areas:

- `/api/notifications`
- `/api/notification-rules`
- `/api/notification-preferences`

Owned placement:

```text
modules/notifications/module.json
apps/web/src/app/erp/notifications/...
apps/api/src/modules/notifications/...
packages/db/prisma/fragments/notifications.prisma
docs/modules/notifications/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 32

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 32
Slug: notifications
Name: Notifications & Communication Hub
Expected dependencies: identity

OWNED FRONTEND PAGES
- Notification center
- Templates
- Rules
- Delivery history
- User preferences

PRIMARY DATABASE OBJECTS
- Notification
- NotificationTemplate
- NotificationRule
- DeliveryAttempt

PRIMARY API AREAS
- /api/notifications
- /api/notification-rules
- /api/notification-preferences

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/notifications/module.json. Start status as development.
- Create packages/db/prisma/fragments/notifications.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/notifications/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/notifications/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/notifications/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "notifications" "workflow".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 33 - Workflow, Approvals & Automation (`workflow`)

Dependencies/expected context: access-control + notifications.

Frontend pages:

- `Workflow list`
- `Workflow builder`
- `Approval inbox`
- `Automation history`
- `Rule tester`

Primary database objects:

- `Workflow`
- `WorkflowStep`
- `WorkflowRun`
- `ApprovalRequest`
- `ApprovalDecision`

Primary API areas:

- `/api/workflows`
- `/api/workflow-runs`
- `/api/approvals`

Owned placement:

```text
modules/workflow/module.json
apps/web/src/app/erp/workflow/...
apps/api/src/modules/workflow/...
packages/db/prisma/fragments/workflow.prisma
docs/modules/workflow/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 33

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 33
Slug: workflow
Name: Workflow, Approvals & Automation
Expected dependencies: access-control + notifications

OWNED FRONTEND PAGES
- Workflow list
- Workflow builder
- Approval inbox
- Automation history
- Rule tester

PRIMARY DATABASE OBJECTS
- Workflow
- WorkflowStep
- WorkflowRun
- ApprovalRequest
- ApprovalDecision

PRIMARY API AREAS
- /api/workflows
- /api/workflow-runs
- /api/approvals

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/workflow/module.json. Start status as development.
- Create packages/db/prisma/fragments/workflow.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/workflow/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/workflow/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/workflow/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "workflow" "reporting".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 34 - Reporting, Analytics & BI (`reporting`)

Dependencies/expected context: foundation; reads all completed modules.

Frontend pages:

- `Executive dashboard`
- `Sales reports`
- `Inventory reports`
- `Financial reports`
- `Custom report builder`
- `Export center`

Primary database objects:

- `ReportDefinition`
- `Dashboard`
- `DashboardWidget`
- `ReportRun`

Primary API areas:

- `/api/reports`
- `/api/dashboards`
- `/api/exports`

Owned placement:

```text
modules/reporting/module.json
apps/web/src/app/erp/reporting/...
apps/api/src/modules/reporting/...
packages/db/prisma/fragments/reporting.prisma
docs/modules/reporting/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 34

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 34
Slug: reporting
Name: Reporting, Analytics & BI
Expected dependencies: foundation; reads all completed modules

OWNED FRONTEND PAGES
- Executive dashboard
- Sales reports
- Inventory reports
- Financial reports
- Custom report builder
- Export center

PRIMARY DATABASE OBJECTS
- ReportDefinition
- Dashboard
- DashboardWidget
- ReportRun

PRIMARY API AREAS
- /api/reports
- /api/dashboards
- /api/exports

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/reporting/module.json. Start status as development.
- Create packages/db/prisma/fragments/reporting.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/reporting/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/reporting/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/reporting/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "reporting" "ai".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 35 - Inbuilt AI Assistant & Business Agents (`ai`)

Dependencies/expected context: workflow + reporting + access-control.

Frontend pages:

- `AI assistant`
- `AI action approval`
- `AI insights`
- `AI history`
- `AI settings`

Primary database objects:

- `AiConversation`
- `AiMessage`
- `AiAction`
- `AiApproval`
- `AiInsight`

Primary API areas:

- `/api/ai/chat`
- `/api/ai/actions`
- `/api/ai/insights`

Owned placement:

```text
modules/ai/module.json
apps/web/src/app/erp/ai/...
apps/api/src/modules/ai/...
packages/db/prisma/fragments/ai.prisma
docs/modules/ai/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 35

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 35
Slug: ai
Name: Inbuilt AI Assistant & Business Agents
Expected dependencies: workflow + reporting + access-control

OWNED FRONTEND PAGES
- AI assistant
- AI action approval
- AI insights
- AI history
- AI settings

PRIMARY DATABASE OBJECTS
- AiConversation
- AiMessage
- AiAction
- AiApproval
- AiInsight

PRIMARY API AREAS
- /api/ai/chat
- /api/ai/actions
- /api/ai/insights

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/ai/module.json. Start status as development.
- Create packages/db/prisma/fragments/ai.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/ai/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/ai/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/ai/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "ai" "i18n".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 36 - Languages, Currency, Locale & Globalization (`i18n`)

Dependencies/expected context: company.

Frontend pages:

- `Language settings`
- `Currency settings`
- `Locale settings`
- `Translation overrides`
- `Regional formats`

Primary database objects:

- `Locale`
- `Currency`
- `ExchangeRate`
- `TranslationOverride`

Primary API areas:

- `/api/locales`
- `/api/currencies`
- `/api/exchange-rates`

Owned placement:

```text
modules/i18n/module.json
apps/web/src/app/erp/i18n/...
apps/api/src/modules/i18n/...
packages/db/prisma/fragments/i18n.prisma
docs/modules/i18n/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 36

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 36
Slug: i18n
Name: Languages, Currency, Locale & Globalization
Expected dependencies: company

OWNED FRONTEND PAGES
- Language settings
- Currency settings
- Locale settings
- Translation overrides
- Regional formats

PRIMARY DATABASE OBJECTS
- Locale
- Currency
- ExchangeRate
- TranslationOverride

PRIMARY API AREAS
- /api/locales
- /api/currencies
- /api/exchange-rates

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/i18n/module.json. Start status as development.
- Create packages/db/prisma/fragments/i18n.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/i18n/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/i18n/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/i18n/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "i18n" "saas-admin".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 37 - Tenant Subscription, Plans & SaaS Billing (`saas-admin`)

Dependencies/expected context: foundation + payments.

Frontend pages:

- `Subscription`
- `Plans`
- `Usage`
- `Invoices`
- `Module entitlements`
- `Tenant settings`

Primary database objects:

- `SubscriptionPlan`
- `TenantSubscription`
- `UsageRecord`
- `ModuleEntitlement`

Primary API areas:

- `/api/saas/plans`
- `/api/saas/subscriptions`
- `/api/saas/usage`

Owned placement:

```text
modules/saas-admin/module.json
apps/web/src/app/erp/saas-admin/...
apps/api/src/modules/saas-admin/...
packages/db/prisma/fragments/saas-admin.prisma
docs/modules/saas-admin/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 37

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 37
Slug: saas-admin
Name: Tenant Subscription, Plans & SaaS Billing
Expected dependencies: foundation + payments

OWNED FRONTEND PAGES
- Subscription
- Plans
- Usage
- Invoices
- Module entitlements
- Tenant settings

PRIMARY DATABASE OBJECTS
- SubscriptionPlan
- TenantSubscription
- UsageRecord
- ModuleEntitlement

PRIMARY API AREAS
- /api/saas/plans
- /api/saas/subscriptions
- /api/saas/usage

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/saas-admin/module.json. Start status as development.
- Create packages/db/prisma/fragments/saas-admin.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/saas-admin/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/saas-admin/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/saas-admin/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "saas-admin" "founder-console".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 38 - Founder Platform Console (`founder-console`)

Dependencies/expected context: saas-admin + security.

Frontend pages:

- `Tenant directory`
- `Tenant health`
- `Feature flags`
- `Module control`
- `Platform usage`
- `Security events`
- `Support access approvals`

Primary database objects:

- `FeatureFlag`
- `TenantHealthSnapshot`
- `SupportAccessGrant`
- `PlatformEvent`

Primary API areas:

- `/api/platform/tenants`
- `/api/platform/features`
- `/api/platform/health`
- `/api/platform/support-access`

Owned placement:

```text
modules/founder-console/module.json
apps/web/src/app/erp/founder-console/...
apps/api/src/modules/founder-console/...
packages/db/prisma/fragments/founder-console.prisma
docs/modules/founder-console/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 38

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 38
Slug: founder-console
Name: Founder Platform Console
Expected dependencies: saas-admin + security

OWNED FRONTEND PAGES
- Tenant directory
- Tenant health
- Feature flags
- Module control
- Platform usage
- Security events
- Support access approvals

PRIMARY DATABASE OBJECTS
- FeatureFlag
- TenantHealthSnapshot
- SupportAccessGrant
- PlatformEvent

PRIMARY API AREAS
- /api/platform/tenants
- /api/platform/features
- /api/platform/health
- /api/platform/support-access

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/founder-console/module.json. Start status as development.
- Create packages/db/prisma/fragments/founder-console.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/founder-console/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/founder-console/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/founder-console/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "founder-console" "support".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 39 - Helpdesk, Knowledge Base & Guided Onboarding (`support`)

Dependencies/expected context: identity + notifications.

Frontend pages:

- `Support tickets`
- `Ticket details`
- `Knowledge base`
- `Onboarding checklist`
- `Diagnostic bundle`

Primary database objects:

- `SupportTicket`
- `SupportMessage`
- `KnowledgeArticle`
- `OnboardingTask`

Primary API areas:

- `/api/support/tickets`
- `/api/knowledge`
- `/api/onboarding`

Owned placement:

```text
modules/support/module.json
apps/web/src/app/erp/support/...
apps/api/src/modules/support/...
packages/db/prisma/fragments/support.prisma
docs/modules/support/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 39

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 39
Slug: support
Name: Helpdesk, Knowledge Base & Guided Onboarding
Expected dependencies: identity + notifications

OWNED FRONTEND PAGES
- Support tickets
- Ticket details
- Knowledge base
- Onboarding checklist
- Diagnostic bundle

PRIMARY DATABASE OBJECTS
- SupportTicket
- SupportMessage
- KnowledgeArticle
- OnboardingTask

PRIMARY API AREAS
- /api/support/tickets
- /api/knowledge
- /api/onboarding

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/support/module.json. Start status as development.
- Create packages/db/prisma/fragments/support.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/support/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/support/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/support/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "support" "integrations".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 40 - Integration Hub, API Keys & Webhooks (`integrations`)

Dependencies/expected context: identity + company.

Frontend pages:

- `Integrations`
- `API keys`
- `Webhook endpoints`
- `Webhook history`
- `Integration logs`

Primary database objects:

- `Integration`
- `ApiKey`
- `WebhookEndpoint`
- `WebhookDelivery`
- `IntegrationLog`

Primary API areas:

- `/api/integrations`
- `/api/api-keys`
- `/api/webhooks`

Owned placement:

```text
modules/integrations/module.json
apps/web/src/app/erp/integrations/...
apps/api/src/modules/integrations/...
packages/db/prisma/fragments/integrations.prisma
docs/modules/integrations/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 40

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 40
Slug: integrations
Name: Integration Hub, API Keys & Webhooks
Expected dependencies: identity + company

OWNED FRONTEND PAGES
- Integrations
- API keys
- Webhook endpoints
- Webhook history
- Integration logs

PRIMARY DATABASE OBJECTS
- Integration
- ApiKey
- WebhookEndpoint
- WebhookDelivery
- IntegrationLog

PRIMARY API AREAS
- /api/integrations
- /api/api-keys
- /api/webhooks

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/integrations/module.json. Start status as development.
- Create packages/db/prisma/fragments/integrations.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/integrations/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/integrations/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/integrations/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "integrations" "security".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 41 - Security, Audit, Data Retention & Compliance Controls (`security`)

Dependencies/expected context: identity + access-control.

Frontend pages:

- `Audit log`
- `Security events`
- `Device sessions`
- `Data retention`
- `Backup status`
- `Access review`

Primary database objects:

- `AuditLog`
- `SecurityEvent`
- `DeviceTrust`
- `RetentionPolicy`
- `AccessReview`

Primary API areas:

- `/api/audit`
- `/api/security/events`
- `/api/security/devices`
- `/api/security/access-review`

Owned placement:

```text
modules/security/module.json
apps/web/src/app/erp/security/...
apps/api/src/modules/security/...
packages/db/prisma/fragments/security.prisma
docs/modules/security/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 41

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 41
Slug: security
Name: Security, Audit, Data Retention & Compliance Controls
Expected dependencies: identity + access-control

OWNED FRONTEND PAGES
- Audit log
- Security events
- Device sessions
- Data retention
- Backup status
- Access review

PRIMARY DATABASE OBJECTS
- AuditLog
- SecurityEvent
- DeviceTrust
- RetentionPolicy
- AccessReview

PRIMARY API AREAS
- /api/audit
- /api/security/events
- /api/security/devices
- /api/security/access-review

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/security/module.json. Start status as development.
- Create packages/db/prisma/fragments/security.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/security/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/security/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/security/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "security" "release".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

### Module 42 - Final Integration, QA, Build & Release (`release`)

Dependencies/expected context: all enabled modules.

Frontend pages:

- `System health`
- `Module verification`
- `Release checklist`
- `Migration status`
- `Deployment status`

Primary database objects:

- `ReleaseRecord`
- `MigrationRecord`
- `BuildRecord`

Primary API areas:

- `/api/system/modules`
- `/api/system/release`
- `/api/system/migrations`

Owned placement:

```text
modules/release/module.json
apps/web/src/app/erp/release/...
apps/api/src/modules/release/...
packages/db/prisma/fragments/release.prisma
docs/modules/release/README.md
```

#### COPY-PASTE SEGMENT - BUILD MODULE 42

```text
You are implementing ONE independently runnable RPOS ERP module on macOS.

NON-NEGOTIABLE EXECUTION RULES
1. Project root is exactly: /Volumes/My4tb 1/RPOS_ERP
2. Work only through terminal commands. Do not tell me to open VS Code, nano, vim, an editor, or a GUI.
3. Do not use an AI patch as the final persistence mechanism. Write complete real files using mkdir, cat <<'EOF', cp, mv, node scripts, package-manager commands, migrations and tests.
4. Never depend on the prior chat. Inspect the disk first. If a shared RPOS foundation is missing, create the minimum canonical foundation required by this module without asking me to reconstruct old work.
5. Never delete or rewrite another completed module merely to make this module work. Integration must happen through module manifests and generated registries.
6. Every module owns its own frontend pages, backend source, DB schema fragment, tests, docs, and module.json manifest.
7. Before touching files, make a local Git checkpoint if the repository has uncommitted changes. Git must stay local on My4tb 1 unless I separately request a remote.
8. Every command block must be safe with spaces in the drive name by quoting paths.
9. Use TypeScript for web/API code. Use the project package manager and versions already recorded by the repository lockfile. Do not randomly upgrade unrelated packages.
10. Validate input, enforce tenant scoping, enforce authorization, and never trust a tenant/company ID supplied by the browser without server-side access checks.
11. Add unit/API tests and at least one smoke test for the module.
12. Run integration generation, schema validation, typecheck, lint, relevant tests and build before declaring the module complete.
13. If something fails, diagnose and fix it in this same run. Do not hide failures.
14. At completion, update the module manifest, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md and create a Git checkpoint.
15. Final terminal output must print: module completed, files created/changed, tests passed/failed, database changes, routes, API endpoints, current Git commit, exact next recommended module, and the path to RESUME_PROMPT.md.

MODULE TO BUILD
Number: 42
Slug: release
Name: Final Integration, QA, Build & Release
Expected dependencies: all enabled modules

OWNED FRONTEND PAGES
- System health
- Module verification
- Release checklist
- Migration status
- Deployment status

PRIMARY DATABASE OBJECTS
- ReleaseRecord
- MigrationRecord
- BuildRecord

PRIMARY API AREAS
- /api/system/modules
- /api/system/release
- /api/system/migrations

IMPLEMENTATION PROCEDURE
A. PREFLIGHT
- Export RPOS_VOLUME="/Volumes/My4tb 1" and RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP". Verify the volume exists and cd to the quoted root path.
- Read RPOS_ROOT.txt, docs/CURRENT_PROJECT_STATE.md, docs/RESUME_PROMPT.md, git status/log and all existing module manifests if present.
- If git has uncommitted changes, create a local pre-module checkpoint commit so nothing is lost.
- If the project foundation or tools/integrate-modules.mjs/tools/update-project-state.mjs are missing, create the canonical minimum versions before continuing.

B. CREATE THIS MODULE'S REAL FILES
- Create modules/release/module.json. Start status as development.
- Create packages/db/prisma/fragments/release.prisma with tenant-scoped relational models, indexes, uniqueness constraints, timestamps and safe status fields. Avoid duplicate model names already defined by another module; extend via relations where appropriate.
- Create apps/api/src/modules/release/ with NestJS module, controller(s), service(s), DTO validation, authorization guards/policies, repository/database access, structured errors and tests.
- Create the frontend routes/pages needed for every page listed above. Use the existing shared design system if present. Each page must include loading, empty, success and failure states where applicable.
- If this module needs a special operational UI (POS/KDS/WMS/designer/board), keep durable truth server-side and make client actions idempotent.
- Add docs/modules/release/README.md describing scope, entities, routes, APIs, permissions, events, test commands and integration assumptions.

C. TERMINAL-ONLY OUTPUT FORMAT
- Do not merely describe code. Produce executable terminal blocks that create the directories and full files with cat <<'EOF'. For an existing owned file, first create a timestamped copy under backups/runtime/release/, then replace the full file.
- Do not ask me to manually paste code into an editor.
- Do not use a temporary patch as the only place where the change exists.

D. MODULE INDEPENDENCE
- Do not manually append imports/navigation/schema to many central files. Put integration metadata in module.json and run node tools/integrate-modules.mjs.
- If one stable central bootstrap hook is required, create it once in the foundation and make it consume generated registries.
- Do not modify another module unless a compile/test failure proves a shared contract must change. If a shared contract changes, document it and test affected modules.

E. TEST / VERIFY
- Generate integration outputs. Validate composed database schema. Run typecheck, lint, relevant API/unit tests, smoke test and production build using existing package scripts.
- Test tenant isolation and permission denial, not only the success path.
- Leave module status as development/blocked if any required test fails. Mark complete only after successful verification.

F. PERSIST CONTEXT
- Update module.json with final routes, permissions, schema fragments, tests, version and status.
- Run tools/checkpoint.sh "release" "release-complete".
- Confirm docs/CURRENT_PROJECT_STATE.md and docs/RESUME_PROMPT.md exist on /Volumes/My4tb 1/RPOS_ERP.

FINAL RESPONSE
Give me one concise completion report and then print a single copy-paste terminal command I can run to display the resume context tomorrow:
cat "/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md"
```

Completion gate: all listed pages exist; APIs enforce tenant/permission boundaries; schema is integrated; tests and build pass; manifest is `complete`; checkpoint and resume files are regenerated.

## 12. How all independently-created folders become one RPOS application

There is no manual “merge all code” day. The modules are already stored under one canonical project root. Integration is a repeatable generation/build operation. Each module owns its source files; only registries, navigation summaries and composed database schema are generated.

### Final integration command sequence

```bash
export RPOS_VOLUME="/Volumes/My4tb 1"
export RPOS_ROOT="$RPOS_VOLUME/RPOS_ERP"
set -euo pipefail
cd "$RPOS_ROOT"

# Save anything currently uncommitted before integration.
git add -A
if ! git diff --cached --quiet; then git commit -m "checkpoint: before full integration"; fi

# Regenerate central composition from all module.json manifests.
node tools/integrate-modules.mjs

# Inspect generated index and current module state.
cat docs/generated/MODULE_INDEX.md

# Use the scripts that exist in the root workspace; typical sequence:
# pnpm install --frozen-lockfile
# pnpm db:validate
# pnpm db:generate
# pnpm typecheck
# pnpm lint
# pnpm test
# pnpm test:e2e
# pnpm build
# Exact commands must come from the repository package.json, not from memory.

# Generate durable state and final local checkpoint.
./tools/checkpoint.sh "full-integration" "release/QA"

echo "Combined RPOS project root: $RPOS_ROOT"
echo "Resume context: $RPOS_ROOT/docs/RESUME_PROMPT.md"
```

### Integration rules that prevent conflicts

- Web pages live in module-owned route folders. Shared layout/components are changed only through explicit shared contracts.
- API logic lives in module-owned NestJS folders. A generated registry/bootstrap imports enabled modules instead of each prompt hand-editing the same AppModule repeatedly.
- Database models live in independent fragments; the integration tool creates the composed schema. The composed schema is generated output and should not be hand-maintained.
- Navigation reads generated manifest data. Adding a module therefore does not require manually editing the menu in every segment.
- Feature flags and SaaS entitlements decide whether a tenant can see/use a module; physically installed modules can remain disabled.

## 13. Daily stop procedure

```bash
export RPOS_ROOT="/Volumes/My4tb 1/RPOS_ERP"
cd "$RPOS_ROOT"

# Replace current-module and next-module with real slugs.
./tools/checkpoint.sh "current-module" "next-module"

# Confirm the project is physically on the HDD.
pwd
df -h "$RPOS_ROOT"
git status --short
git log -5 --oneline

# The following file is what you copy into tomorrow's new AI session.
cat "$RPOS_ROOT/docs/RESUME_PROMPT.md"
```

## 14. New-day restart procedure

In a new AI/Codex session you can paste the contents of `docs/RESUME_PROMPT.md`. If the AI has direct terminal access, the following segment is sufficient to force disk-based recovery rather than conversation-memory guessing:

```text
You are continuing my RPOS ERP project. Do not use conversation memory as project truth.
The canonical root is /Volumes/My4tb 1/RPOS_ERP.
Use terminal only. First verify the external volume is mounted, then read:
- RPOS_ROOT.txt
- docs/CURRENT_PROJECT_STATE.md
- docs/RESUME_PROMPT.md
- docs/generated/MODULE_INDEX.md
- all modules/*/module.json
- git status
- git log -10 --oneline
Then identify the next recommended module from the state file and continue only that module using the same terminal-only, module-independent, manifest-based rules. Do not rebuild completed modules unless tests prove they are broken.
```

## 15. Recovery if a module fails or an AI session hangs

```bash
export RPOS_ROOT="/Volumes/My4tb 1/RPOS_ERP"
cd "$RPOS_ROOT"

git status
git log --oneline --decorate -15

# See exactly what changed since the last commit.
git diff

# Save the current broken attempt without losing it.
git add -A
git commit -m "wip: preserve interrupted module attempt" || true

# Regenerate context so the next AI can diagnose from disk.
node tools/update-project-state.mjs --last="interrupted-module" --next="diagnose interrupted module"
cat docs/RESUME_PROMPT.md
```

Do not automatically run destructive reset/clean commands when you are uncertain. Preserve the interrupted state first, then diagnose.

## 16. Backup strategy for the 4 TB external drive

The external HDD solves local capacity and keeps the full RPOS project together, but one physical drive is still a single point of failure. The project should therefore use local Git on the HDD from day one, and you should eventually add a second backup target or private remote repository. The source tree itself must never depend on an AI conversation or temporary patch.

Suggested local backup snapshot command:

```bash
export RPOS_ROOT="/Volumes/My4tb 1/RPOS_ERP"
STAMP="$(date +%Y%m%d-%H%M%S)"
mkdir -p "/Volumes/My4tb 1/RPOS_BACKUPS"
tar --exclude='node_modules' --exclude='.next' --exclude='dist' \
  -czf "/Volumes/My4tb 1/RPOS_BACKUPS/RPOS_${STAMP}.tar.gz" \
  -C "/Volumes/My4tb 1" RPOS_ERP
ls -lh "/Volumes/My4tb 1/RPOS_BACKUPS/RPOS_${STAMP}.tar.gz"
```

## 17. Definition of Done for every module

- All required pages/routes exist and handle loading, empty, failure and success states.
- Backend controllers/services/DTOs exist and use server-side tenant scoping and authorization.
- Database models/relations/indexes are in the module schema fragment and composed schema validates.
- Critical mutations generate audit events or integrate with the audit contract.
- Unit/API tests cover happy path plus unauthorized/other-tenant denial.
- Module manifest lists exact routes, API source, schema fragments, permissions, tests and dependencies.
- Integration generator completes without errors.
- Typecheck, lint, module tests and production build pass; if not, status is not `complete`.
- `docs/CURRENT_PROJECT_STATE.md` and `docs/RESUME_PROMPT.md` are regenerated.
- A local Git checkpoint exists after successful completion.

## 18. Recommended first development sessions

Do not begin with all industry packs. Get one complete business transaction working end to end first.

- Session 1: Module 00 Foundation and recovery system.
- Session 2: Module 01 Identity.
- Session 3: Module 02 Company.
- Session 4: Module 03 Locations.
- Session 5: Module 04 Access Control.
- Session 6: Module 05 Catalog.
- Session 7: Module 07 Inventory (after catalog masters as needed).
- Session 8: Module 08 Pricing.
- Session 9: Module 09 Tax.
- Session 10: Module 10 Register.
- Session 11: Module 11 POS.
- At this point perform an end-to-end sale: login -> company/store -> register -> scan item -> pricing/tax -> payment stub -> stock decrement -> receipt -> audit/state checkpoint.

## 19. Golden rule for future AI/Codex prompts

Never tell the AI “continue from what we discussed yesterday.” Tell it to continue from `/Volumes/My4tb 1/RPOS_ERP/docs/RESUME_PROMPT.md`. Conversation memory becomes optional; your external-drive project state remains authoritative.
