# Product Spec: Allergy Ingredient Checker with Barcode Scanning

## 1. Product Name

**SafeBite**

## 2. Product Purpose

SafeBite helps people with food allergies check packaged foods by scanning the product barcode. The system looks up the food product in a database, retrieves available ingredient and allergen information, compares it against the user’s allergy profile, and provides a risk result.

The product should clearly explain that it is a **screening tool**, not a guarantee that a food is safe.

## 3. Core Concept

The user scans the barcode on a packaged food item.

The barcode does **not** directly contain the ingredient list. It identifies the product using a UPC, EAN, or GTIN code. SafeBite then uses that code to search a product database, such as Open Food Facts or another product data source.

If product ingredient data is found, the system checks the ingredients against the user’s allergies.

If ingredient data is missing or incomplete, the user can upload a photo of the ingredient label or enter the ingredients manually.

## 4. Target Users

Primary users:

- People with food allergies
- Parents checking food for children
- College students buying packaged food
- Travelers checking unfamiliar products
- Caregivers helping elderly or children avoid allergens

Secondary users:

- Schools
- Camps
- Small food service providers
- Health-conscious consumers

## 5. MVP User Flow

### Flow A: Barcode Scan — Primary Flow

1. User opens the website.
2. User selects or confirms allergy profile.
3. User clicks **Scan Barcode**.
4. Website opens phone or computer camera.
5. User scans product barcode.
6. System reads UPC/EAN/GTIN code.
7. Backend searches product database.
8. If product is found, system displays:
   - Product name
   - Brand
   - Barcode
   - Ingredient list
   - Allergen statement, if available
   - Trace or “may contain” warning, if available
9. User confirms whether the displayed product matches the physical package.
10. System checks ingredient data against the user’s allergy profile.
11. Website returns allergy result.

### Flow B: Product Found, But Ingredient Data Missing

1. User scans barcode.
2. Product is found.
3. Ingredient list is missing or incomplete.
4. Website shows:

> We found the product, but ingredient information is missing or incomplete.

5. User is offered backup options:
   - Upload ingredient label photo
   - Type/paste ingredient list manually
   - Search another product

### Flow C: Barcode Not Found

1. User scans barcode.
2. No product is found in the database.
3. Website shows:

> Product not found. Please scan the ingredient label or enter the ingredients manually.

4. User can continue with OCR or manual entry.

### Flow D: Ingredient Label Photo Backup

1. User uploads or takes a photo of the ingredient label.
2. OCR extracts the ingredient text.
3. User reviews and edits extracted text.
4. System checks ingredients against selected allergies.
5. Website returns result.

## 6. Allergen Coverage

For the U.S. MVP, support the 9 major food allergens:

- Milk
- Eggs
- Fish
- Crustacean shellfish
- Tree nuts
- Peanuts
- Wheat
- Soybeans
- Sesame

Also allow custom allergens, such as:

- Gluten
- Corn
- Coconut
- Garlic
- Onion
- Mustard
- Red dye
- Specific fruits
- Specific spices

## 7. Key Website Features

### 7.1 Barcode Scanner

The scanner should support:

- UPC-A
- UPC-E
- EAN-8
- EAN-13
- GTIN

User interface:

- Large **Scan Barcode** button
- Camera permission request
- Barcode scanning frame
- Manual barcode entry option
- Retry scan button

Recommended fallback:

> Cannot scan? Enter barcode manually.

### 7.2 Product Lookup

After scanning, the backend should search product databases.

MVP database source:

- Open Food Facts

Possible later sources:

- USDA FoodData Central
- Commercial UPC/product databases
- Retailer APIs
- Manufacturer data feeds

The lookup should return:

| Field | Required for MVP |
|---|---|
| Barcode | Yes |
| Product name | Yes |
| Brand | Yes |
| Ingredients | Yes, if available |
| Allergen statement | Preferred |
| May contain / traces | Preferred |
| Product image | Optional |
| Country | Optional |
| Last updated date | Preferred |

### 7.3 Product Confirmation Step

Before checking allergens, the website should ask the user to confirm the database result.

Example screen:

**We found this product:**

- Product: Example Granola Bar
- Brand: Example Brand
- Barcode: 012345678905
- Ingredients: oats, sugar, peanut butter, soy lecithin

**Please compare this with your package label. Ingredients may change.**

Buttons:

- **Looks correct — check allergens**
- **Ingredients are different — scan label**
- **Enter ingredients manually**

This confirmation step is important because product databases may be outdated or incomplete.

### 7.4 Allergy Profile

Users can select allergies before scanning.

For logged-in users, the system can save allergy profiles.

Example:

```json
{
  "user_id": "user_123",
  "profiles": [
    {
      "profile_name": "Jennifer",
      "allergies": ["peanut", "sesame", "milk"],
      "risk_level": "strict"
    }
  ]
}
```

Possible profile types:

- My profile
- Child profile
- Family member profile

### 7.5 Allergy Risk Levels

Allow users to choose risk sensitivity.

| Risk Level | Behavior |
|---|---|
| Standard | Flags clear ingredient matches |
| Strict | Flags clear matches plus “may contain” and “shared equipment” warnings |
| Custom | User can choose how cautious the system should be |

For allergy-related tools, **Strict** should be the recommended default.

### 7.6 Allergen Dictionary

The site needs its own allergen dictionary, even if the product database has allergen fields.

Reason: Product databases may not consistently identify hidden allergen names.

Example dictionary:

| Ingredient Term | Allergen |
|---|---|
| Whey | Milk |
| Casein | Milk |
| Lactose | Milk |
| Milk powder | Milk |
| Albumin | Egg |
| Egg white | Egg |
| Semolina | Wheat |
| Durum | Wheat |
| Soy lecithin | Soy |
| Soy protein | Soy |
| Tahini | Sesame |
| Sesame oil | Sesame |
| Pecan | Tree nut |
| Almond | Tree nut |
| Cashew | Tree nut |
| Peanut oil | Peanut |
| Shrimp | Shellfish |
| Crab | Shellfish |

### 7.7 Cross-Contact Warning Detection

The system should detect statements such as:

- May contain peanuts
- May contain tree nuts
- Made in a facility that processes milk
- Processed on shared equipment with soy
- May contain traces of sesame

These should trigger at least a **Possible Risk** result.

## 8. Result Types

Use careful wording.

### Result 1: Contains Allergen

Use when a selected allergen is clearly found.

Example:

**Result: Contains Allergen**

This product appears to contain one or more allergens in your profile.

Detected:

| Allergen | Matched Term |
|---|---|
| Peanut | peanut butter |
| Soy | soy lecithin |

### Result 2: Possible Risk

Use when the ingredient list has unclear terms or cross-contact warnings.

Example:

**Result: Possible Risk**

No direct allergen ingredient was found, but this product has a warning that may matter for your allergy profile.

Detected warning:

> May contain traces of peanuts.

### Result 3: No Matched Allergen Found

Use when no selected allergen is detected in the available ingredient data.

Do **not** say:

> Safe to eat.

Use:

> No matched allergen found in the available ingredient information.

Add:

> Please verify against the physical product label before eating.

### Result 4: Ingredient Data Unavailable

Use when the barcode is found but ingredients are missing.

Example:

**Result: Ingredient Data Unavailable**

We found the product, but the database does not include a reliable ingredient list. Please scan the ingredient label or enter the ingredients manually.

## 9. Main Pages

### 9.1 Homepage

Main elements:

- Product name and short description
- Allergy profile selector
- **Scan Barcode** button
- **Enter Barcode Manually** link
- **Scan Ingredient Label Instead** option
- Disclaimer

Example headline:

**Scan packaged food barcodes to check for possible allergens.**

### 9.2 Barcode Scan Page

Main elements:

- Camera view
- Barcode scan frame
- Flashlight toggle for mobile
- Manual barcode entry
- Cancel button

### 9.3 Product Confirmation Page

Main elements:

- Product image, if available
- Product name
- Brand
- Barcode
- Ingredient list
- Allergen statement
- Last updated date, if available
- Confirmation buttons

### 9.4 Result Page

Main elements:

- Overall result
- Detected allergens
- Matched ingredients
- Cross-contact warnings
- Highlighted ingredient list
- Data source
- Disclaimer
- Button to scan another product

### 9.5 Allergy Profile Page

Main elements:

- Saved allergy profiles
- Add/edit allergy list
- Add custom allergen
- Set risk level
- Manage family profiles

### 9.6 Admin Dictionary Page

For admin use:

- Add allergen term
- Edit allergen mapping
- Add synonym
- Review user-reported missing allergen
- Review false positive reports

## 10. Data Model

### User

```json
{
  "id": "user_123",
  "email": "user@example.com",
  "created_at": "2026-06-21T10:00:00Z"
}
```

### Allergy Profile

```json
{
  "id": "profile_123",
  "user_id": "user_123",
  "profile_name": "Jennifer",
  "allergies": ["peanut", "sesame", "milk"],
  "custom_allergies": ["corn"],
  "risk_level": "strict"
}
```

### Product

```json
{
  "barcode": "012345678905",
  "product_name": "Example Granola Bar",
  "brand": "Example Brand",
  "ingredients_text": "oats, sugar, peanut butter, soy lecithin",
  "allergen_statement": "Contains peanuts and soy.",
  "traces_statement": "May contain tree nuts.",
  "data_source": "Open Food Facts",
  "last_updated": "2026-06-01"
}
```

### Allergen

```json
{
  "id": "peanut",
  "name": "Peanut",
  "category": "major_us_allergen"
}
```

### Allergen Term

```json
{
  "id": "term_123",
  "term": "peanut butter",
  "allergen_id": "peanut",
  "match_type": "contains",
  "risk_level": "high"
}
```

### Check Result

```json
{
  "id": "check_123",
  "profile_id": "profile_123",
  "barcode": "012345678905",
  "result": "contains_allergen",
  "matched_allergens": [
    {
      "allergen": "peanut",
      "matched_term": "peanut butter",
      "source": "ingredients_text"
    },
    {
      "allergen": "soy",
      "matched_term": "soy lecithin",
      "source": "ingredients_text"
    }
  ],
  "warnings": [
    {
      "type": "cross_contact",
      "text": "May contain tree nuts."
    }
  ]
}
```

## 11. Matching Logic

### Step 1: Scan Barcode

Read barcode from camera.

Example output:

```json
{
  "barcode": "012345678905",
  "format": "UPC_A"
}
```

### Step 2: Product Lookup

Search product database by barcode.

If found, retrieve:

- Product name
- Brand
- Ingredients
- Allergen statement
- Trace statement

### Step 3: Normalize Text

Convert ingredient text to searchable form.

Example:

```text
Ingredients: Wheat Flour, Sugar, Peanut Butter, Soy Lecithin
```

Normalize to:

```text
wheat flour sugar peanut butter soy lecithin
```

### Step 4: Match Against Allergy Profile

Compare normalized text against allergen dictionary.

Example:

User allergies:

```json
["peanut", "sesame"]
```

Ingredient text:

```text
oats, sugar, peanut butter, soy lecithin
```

Match:

```json
[
  {
    "allergen": "peanut",
    "matched_term": "peanut butter"
  }
]
```

### Step 5: Check Allergen Statement

Example:

```text
Contains: Milk, Soy, Wheat
```

This should be treated as high-confidence allergen data.

### Step 6: Check Cross-Contact Warnings

Example:

```text
May contain peanuts.
```

This should trigger **Possible Risk** or **Contains Allergen Warning**, depending on user risk level.

### Step 7: Return Result

Priority order:

1. If selected allergen appears in ingredients or “Contains” statement:  
   **Contains Allergen**

2. If selected allergen appears only in “may contain” or shared facility warning:  
   **Possible Risk**

3. If ingredient data is missing:  
   **Ingredient Data Unavailable**

4. If no selected allergen is found:  
   **No Matched Allergen Found**

## 12. API Design

### Scan Result Endpoint

Frontend sends barcode to backend.

```http
POST /api/check/barcode
```

Request:

```json
{
  "barcode": "012345678905",
  "profile_id": "profile_123"
}
```

Response:

```json
{
  "status": "product_found",
  "product": {
    "barcode": "012345678905",
    "product_name": "Example Granola Bar",
    "brand": "Example Brand",
    "ingredients_text": "oats, sugar, peanut butter, soy lecithin",
    "allergen_statement": "Contains peanuts and soy.",
    "traces_statement": "May contain tree nuts.",
    "data_source": "Open Food Facts"
  },
  "requires_user_confirmation": true
}
```

### Confirm and Check Endpoint

```http
POST /api/check/confirm
```

Request:

```json
{
  "barcode": "012345678905",
  "profile_id": "profile_123",
  "user_confirmed_product": true
}
```

Response:

```json
{
  "result": "contains_allergen",
  "display_result": "Contains Allergen",
  "matched_allergens": [
    {
      "allergen": "peanut",
      "matched_term": "peanut butter",
      "source": "ingredients_text"
    }
  ],
  "warnings": [
    {
      "type": "cross_contact",
      "text": "May contain tree nuts."
    }
  ],
  "message": "This product appears to contain one or more allergens in your profile."
}
```

### Manual Ingredient Check Endpoint

```http
POST /api/check/ingredients
```

Request:

```json
{
  "profile_id": "profile_123",
  "ingredients_text": "wheat flour, sugar, whey, soy lecithin"
}
```

Response:

```json
{
  "result": "contains_allergen",
  "matched_allergens": [
    {
      "allergen": "milk",
      "matched_term": "whey"
    },
    {
      "allergen": "soy",
      "matched_term": "soy lecithin"
    }
  ]
}
```

## 13. Recommended Technology Stack

### Frontend

- Next.js
- React
- Tailwind CSS
- Mobile-first design

### Barcode Scanning

Possible libraries:

- ZXing
- QuaggaJS
- html5-qrcode

For web MVP, **html5-qrcode** is a practical choice because it supports camera-based scanning in the browser.

### Backend

- Next.js API routes, Node.js, or Express
- Product lookup service
- Allergen matching service
- PostgreSQL database

### Database

- PostgreSQL
- Supabase or Neon for simple hosted database

### OCR Backup

For ingredient label scanning:

- Google Vision API
- AWS Textract
- Azure AI Vision
- Tesseract for prototype only

### Hosting

- Vercel for frontend
- Supabase or Neon for database
- Cloudflare R2 or AWS S3 for temporary image uploads

## 14. MVP Scope

### Include in Version 1

- Barcode scanner
- Manual barcode entry
- Product lookup using Open Food Facts
- Product confirmation screen
- Allergy profile selector
- 9 major U.S. allergens
- Custom allergy entry
- Allergen synonym dictionary
- Ingredient matching logic
- Cross-contact warning detection
- Result page
- Manual ingredient entry backup
- Basic admin page for allergen dictionary

### Include in Version 1.1

- Ingredient label photo OCR
- Saved user accounts
- Family allergy profiles
- Check history
- User feedback: “ingredient data is wrong”

### Exclude from MVP

- Restaurant menu checker
- Mobile app
- Manufacturer integrations
- Full medical recommendation engine
- “Safe to eat” claims
- International allergen rules
- AI-based diagnosis or medical advice

## 15. Acceptance Criteria

### Barcode Scanning

- User can open camera from mobile browser.
- User can scan common UPC/EAN barcode.
- User can manually enter barcode if scan fails.
- System shows clear error if barcode cannot be read.

### Product Lookup

- System searches product database by barcode.
- If product is found, product name and brand are displayed.
- If ingredients are found, ingredients are displayed.
- If ingredients are missing, system prompts user to scan label or enter ingredients.

### Allergy Check

- System compares ingredients against selected allergy profile.
- System flags direct allergen matches.
- System flags known synonym matches.
- System detects “contains” allergen statements.
- System detects “may contain” and shared-equipment warnings.
- System returns one of the defined result types.

### Safety

- System never says “safe to eat.”
- System always reminds user to verify the physical package label.
- System warns when product database data may be incomplete.
- System shows source of ingredient data.

## 16. Error Handling

### Barcode Scan Failed

Message:

> We could not read the barcode. Please try again or enter the barcode manually.

### Product Not Found

Message:

> Product not found in our database. Please scan the ingredient label or enter ingredients manually.

### Ingredient Missing

Message:

> Product found, but ingredient information is not available. Please verify the package label manually.

### Database Lookup Error

Message:

> Product lookup is temporarily unavailable. Please try again or enter ingredients manually.

### Camera Permission Denied

Message:

> Camera access is needed to scan a barcode. You can also enter the barcode manually.

## 17. Safety Disclaimer

Display this disclaimer on result pages:

> SafeBite helps identify possible allergens based on available product and ingredient data. Product information may be incomplete, outdated, or different from your physical package. Always read the package label before eating. This tool does not provide medical advice and cannot guarantee that a product is safe.

## 18. Example End-to-End Scenario

User profile:

```json
{
  "profile_name": "Jennifer",
  "allergies": ["peanut", "sesame"],
  "risk_level": "strict"
}
```

Scanned product result:

```json
{
  "barcode": "012345678905",
  "product_name": "Example Snack Bar",
  "brand": "Example Brand",
  "ingredients_text": "oats, sugar, peanut butter, soy lecithin",
  "traces_statement": "May contain sesame."
}
```

System result:

**Contains Allergen**

Detected:

| Allergen | Matched Term | Source |
|---|---|---|
| Peanut | peanut butter | Ingredients |

Additional warning:

| Warning | Source |
|---|---|
| May contain sesame | Trace statement |

Display message:

> This product appears to contain peanut and may have sesame cross-contact risk. Please verify the physical package label before eating.

## 19. Product Summary

SafeBite is a barcode-first allergy checking website for packaged foods. Users scan a product barcode, confirm the matched product, and receive an allergy risk result based on available ingredient and allergen data. If barcode data is missing or incomplete, users can scan the ingredient label or enter ingredients manually. The system supports major U.S. allergens, custom allergy profiles, allergen synonym matching, and cross-contact warnings. The product must avoid claiming that any food is safe and should always instruct users to verify the physical package label.
