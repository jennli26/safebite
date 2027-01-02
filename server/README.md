# SafeBite Backend

Express API (SQLite locally, Azure Cosmos DB when hosted) for the SafeBite allergy checker, implementing the product
spec (`../../safebite_barcode_allergy_checker_spec.md`, sections 10–12).

## Run

Requires Node.js 22.18 or later, which runs the TypeScript sources directly (there
is no build step).

```bash
cd safebite/server
npm install
npm start          # http://localhost:4000
```

Run `npm run typecheck` to check types and `npm test` to run the tests. API types
shared with the clients live in `../shared/api-types.ts`.

The admin, profile and history endpoints are closed by default. To use them while
developing, copy `.env.example` to `.env`, which sets `DEV_ADMIN=true`.

| Variable | Purpose |
|----------|---------|
| `PORT` | Port to listen on (default 4000) |
| `SAFEBITE_DB` | Path of the SQLite file |
| `COSMOS_ENDPOINT`, `COSMOS_DATABASE` | Use Azure Cosmos DB instead of SQLite (database default `safebite`) |
| `COSMOS_KEY` | Key for the Cosmos DB emulator. Leave unset in Azure |
| `AZURE_CLIENT_ID` | Managed identity that signs in to Cosmos DB |
| `ALLOWED_ORIGINS` | Comma-separated sites allowed to call the API (default: any) |
| `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `ADMIN_OBJECT_IDS` | Who may use the admin endpoints |
| `DEV_ADMIN` | `true` skips admin sign-in; ignored when `NODE_ENV` is `production` |

`infra/` sets the hosted values. See [`docs/azure.md`](../docs/azure.md).

The SQLite database (`safebite.db`) is created and
seeded automatically on first start (9 major allergens + synonym dictionary +
a default profile).

## Endpoints

### Allergy check (spec §12)

| Method | Path                     | Purpose |
|--------|--------------------------|---------|
| POST   | `/api/check/barcode`     | Look up a product by barcode (Open Food Facts), return it for confirmation |
| POST   | `/api/check/confirm`     | Confirm the product and run the allergen match; persists a check result |
| POST   | `/api/check/ingredients` | Manual / OCR ingredient check |
| GET    | `/api/check/history`     | Recent check results (optional `?profile_id=`), admin only |

`POST /api/check/barcode`

```json
{ "barcode": "012345678905", "profile_id": "profile_default" }
```

`POST /api/check/confirm`

```json
{ "barcode": "012345678905", "profile_id": "profile_default", "user_confirmed_product": true }
```

`POST /api/check/ingredients`

```json
{ "profile_id": "profile_default", "ingredients_text": "wheat flour, sugar, whey, soy lecithin" }
```

For all check endpoints you may pass `profile_id`, or supply an inline context
with `allergies` (array of allergen ids), `risk_level`, and `include_traces`.

Result `result` values: `contains_allergen`, `possible_risk`, `no_match`,
`ingredient_unavailable` (spec §8). The API never claims a product is "safe to eat".

### Profiles (spec §7.4 / §9.5)

Admin only. The apps keep profiles on the device and do not use these.

`GET/POST /api/profiles`, `GET/PUT/DELETE /api/profiles/:id`

### Allergen reference (spec §6 / §7.6)

`GET /api/allergens` — major allergens, suggested custom allergens, risk levels,
and the full synonym dictionary.

### Admin dictionary (spec §9.6)

Admin only: send a Microsoft Entra ID access token as `Authorization: Bearer …`.

`GET/POST /api/admin/terms`, `PUT/DELETE /api/admin/terms/:id`

### Health

`GET /api/health` — status plus the safety disclaimer (spec §17).

## Data model

The database defaults to `server/safebite.db`. Set `SAFEBITE_DB` to use another
path. SQLite foreign-key enforcement and write-ahead logging (WAL) are enabled
when the backend opens the database. The backend reaches it only through the functions in `store/types.ts`.
`store/sqlite.ts` provides them for local use and `store/cosmos.ts` when hosted.

### In Cosmos DB

Items have the same fields as the API types, with real arrays and booleans.

| Container | Partition key | Items |
|-----------|---------------|-------|
| `reference` | `/kind` | Allergens (`allergen`) and dictionary terms (`term`) |
| `profiles` | `/id` | Allergy profiles |
| `products` | `/id` (barcode) | Cached products |
| `checks` | `/id` | Check history |

There is no `users` container, because nothing uses it yet.

### In SQLite

Tables mirror spec §10. All identifiers and timestamps are stored as `TEXT`;
timestamps use ISO 8601. Boolean values use integers (`0` or `1`), and array/object
values use JSON-encoded `TEXT`.

### `users`

Optional account owner for one or more profiles. Authentication is outside the
MVP, so this table may be empty.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `TEXT` | Primary key | User identifier |
| `email` | `TEXT` | Unique, nullable | User email address |
| `created_at` | `TEXT` | Not null | Creation timestamp |

### `profiles`

Stores an allergy profile. The seeded anonymous profile has a null `user_id`.

| Column | Type | Constraints / default | Description |
|--------|------|-----------------------|-------------|
| `id` | `TEXT` | Primary key | Profile identifier |
| `user_id` | `TEXT` | Nullable foreign key → `users.id`, cascade delete | Owning user |
| `profile_name` | `TEXT` | Not null | Display name |
| `allergies` | `TEXT` | Not null, default `[]` | JSON array of `allergens.id` values |
| `custom_allergies` | `TEXT` | Not null, default `[]` | JSON array of custom allergy definitions |
| `risk_level` | `TEXT` | Not null, default `strict` | Matching sensitivity |
| `include_traces` | `INTEGER` | Not null, default `1` | Whether cross-contact warnings count |
| `created_at` | `TEXT` | Not null | Creation timestamp |

### `products`

Caches product data returned by Open Food Facts.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `barcode` | `TEXT` | Primary key | UPC, EAN, or GTIN barcode |
| `product_name` | `TEXT` | Nullable | Product name |
| `brand` | `TEXT` | Nullable | Brand name |
| `ingredients_text` | `TEXT` | Nullable | Ingredient list used for matching |
| `allergen_statement` | `TEXT` | Nullable | Declared “contains” allergens |
| `traces_statement` | `TEXT` | Nullable | Cross-contact or “may contain” statement |
| `image_url` | `TEXT` | Nullable | Product image URL |
| `country` | `TEXT` | Nullable | Product market or country |
| `data_source` | `TEXT` | Nullable | Origin of the product data |
| `last_updated` | `TEXT` | Nullable | Source record update timestamp |
| `cached_at` | `TEXT` | Not null | Cache insertion/update timestamp |

### `allergens`

Canonical allergens available for profile selection and matching.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | `TEXT` | Primary key | Stable allergen identifier such as `peanut` |
| `name` | `TEXT` | Not null | Display name |
| `category` | `TEXT` | Nullable | Classification such as `major_us_allergen` |

### `allergen_terms`

Synonym dictionary used by the matching engine. `allergen_id` logically refers
to `allergens.id`; the current SQLite schema does not enforce that relationship
with a foreign-key constraint.

| Column | Type | Constraints / default | Description |
|--------|------|-----------------------|-------------|
| `id` | `TEXT` | Primary key | Dictionary-term identifier |
| `term` | `TEXT` | Not null | Ingredient text to match |
| `allergen_id` | `TEXT` | Not null, indexed | Canonical allergen identifier |
| `match_type` | `TEXT` | Not null, default `contains` | Matching strategy |
| `risk_level` | `TEXT` | Not null, default `high` | Risk assigned to a match |
| `created_at` | `TEXT` | Not null | Creation timestamp |

### `check_results`

Audit history for barcode and manually entered ingredient checks.
`profile_id` and `barcode` are optional logical references to `profiles.id` and
`products.barcode`; they are not enforced as foreign keys so anonymous/manual
checks can be retained.

| Column | Type | Constraints / default | Description |
|--------|------|-----------------------|-------------|
| `id` | `TEXT` | Primary key | Check identifier |
| `profile_id` | `TEXT` | Nullable, indexed | Profile used for the check |
| `barcode` | `TEXT` | Nullable | Checked product barcode |
| `result` | `TEXT` | Not null | Result classification |
| `matched_allergens` | `TEXT` | Not null, default `[]` | JSON array of match details |
| `warnings` | `TEXT` | Not null, default `[]` | JSON array of warnings |
| `created_at` | `TEXT` | Not null | Check timestamp |

### Relationships

```text
users 1 ── 0..* profiles
profiles 1 ── 0..* check_results  (logical)
products 1 ── 0..* check_results  (logical)
allergens 1 ── 0..* allergen_terms (logical)
```

The schema is created idempotently at startup. Initial seeding inserts the nine
major allergens, their synonym dictionary, and `profile_default` only when the
corresponding tables are empty.

## Matching logic

`services/matcher.ts` implements the 7-step matching engine (spec §11): normalize
text, match the dictionary against ingredients and the "Contains" statement,
detect cross-contact warnings, and resolve the result by priority order. Strict
risk level honors "may contain" warnings (recommended default).
