# License verification

Each paid or free purchase gets a license key. A hosted app can ask Mini SaaS whether that key is valid for one listing and still active.

## Endpoint

`POST /api/licenses/verify`

```json
{
  "license_key": "ms_example",
  "slug": "your-app-slug"
}
```

`app_id` can be sent instead of `slug`.

## Response

Valid and active:

```json
{ "valid": true, "app_id": "…", "status": "paid" }
```

Unknown key, wrong app, or inactive purchase:

```json
{ "valid": false }
```

The response never includes the buyer's email, user id, or purchase id.

## Access rules

- One-time and free purchases stay valid while the purchase is `paid` or `partially_refunded`.
- Subscriptions stay valid while `paid`, including cancel-at-period-end, until the subscription ends.
- `past_due` stays valid during payment retries.
- `cancelled`, `refunded`, `disputed`, `failed`, and `pending` are not valid.

## Abuse

The endpoint is rate limited. Treat a missing or invalid key as invalid. Do not log full license keys.

## Example

```ts
async function licenseIsActive(licenseKey: string, slug: string) {
  const response = await fetch("https://YOUR_MINI_SAAS_HOST/api/licenses/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ license_key: licenseKey, slug }),
  });
  const payload = (await response.json()) as { valid?: boolean };
  return payload.valid === true;
}
```
