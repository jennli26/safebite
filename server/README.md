# SafeBite Backend

Express + SQLite API for the SafeBite allergy checker, implementing the product
spec (`../../safebite_barcode_allergy_checker_spec.md`, sections 10–12).

## Run

```bash
cd safebite/server
npm install
npm start          # http://localhost:4000
```

Set `PORT` to change the port. The SQLite database (`safebite.db`) is created and
seeded automatically on first start (9 major allergens + synonym dictionary +
a default profile).

## Endpoints

### Allergy check (spec §12)

| Method | Path                     | Purpose |
|--------|--------------------------|---------|
| POST   | `/api/check/barcode`     | Look up a product by barcode (Open Food Facts), return it for confirmation |
| POST   | `/api/check/confirm`     | Confirm the product and run the allergen match; persists a check result |
| POST   | `/api/check/ingredients` | Manual / OCR ingredient check |
| GET    | `/api/check/history`     | Recent check results (optional `?profile_id=`) |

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

`GET/POST /api/profiles`, `GET/PUT/DELETE /api/profiles/:id`

### Allergen reference (spec §6 / §7.6)

`GET /api/allergens` — major allergens, suggested custom allergens, risk levels,
and the full synonym dictionary.

### Admin dictionary (spec §9.6)

`GET/POST /api/admin/terms`, `PUT/DELETE /api/admin/terms/:id`

### Health

`GET /api/health` — status plus the safety disclaimer (spec §17).

## Data model

SQLite tables mirror spec §10: `users`, `profiles`, `products` (lookup cache),
`allergens`, `allergen_terms` (synonym dictionary), `check_results`. The schema
maps directly onto the recommended PostgreSQL design.

## Matching logic

`services/matcher.js` implements the 7-step matching engine (spec §11): normalize
text, match the dictionary against ingredients and the "Contains" statement,
detect cross-contact warnings, and resolve the result by priority order. Strict
risk level honors "may contain" warnings (recommended default).
