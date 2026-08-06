#!/usr/bin/env bash
#
# End-to-end smoke test for a RUNNING Rest-Shop API.
#
# Prerequisites:
#   1. MongoDB running and reachable
#   2. A .env file (see .env.dummy) with MONGOURI / JWT_SECRET / BASE_URL
#   3. The server started:  pnpm start
#
# Usage:
#   ./scripts/smoke.sh                 # tests http://localhost:4000
#   BASE_URL=http://host:port ./scripts/smoke.sh
#
# Each request prints its JSON body and HTTP status. A fresh user is created
# and deleted on every run, so it is safe to run repeatedly.

set -u

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BASE="${BASE_URL:-http://localhost:4000}"
EMAIL="smoke_$(date +%s)@example.com"
PASSWORD="supersecret"
ADMIN_EMAIL="smoke_admin@example.com"
ADMIN_PASSWORD="supersecret"
WEBHOOK_SECRET="${PAYMENT_WEBHOOK_SECRET:-whsec_test}"

line() { printf '\n════════ %s ════════\n' "$1"; }
show() { curl -s -w '\nHTTP %{http_code}\n' "$@"; }
# Pull a JSON string value out of a flat response without needing jq.
field() { sed "s/.*\"$1\":\"//;s/\".*//"; }

if ! curl -s -o /dev/null "$BASE/"; then
  echo "✗ Cannot reach $BASE — is the server running?  (pnpm start)" >&2
  exit 1
fi

line "1) GET /  (welcome)"
show "$BASE/"

line "2) GET /products on empty/any DB  → 200, list"
show "$BASE/products"

line "3) POST /users/signup  → 201, no password in response"
SIGNUP=$(curl -s -X POST "$BASE/users/signup" -H 'Content-Type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}")
echo "$SIGNUP"
USER_ID=$(printf '%s' "$SIGNUP" | field _id)

line "4) POST /users/signup bad email + short password  → 400 (validation)"
show -X POST "$BASE/users/signup" -H 'Content-Type: application/json' \
  -d '{"email":"bad","password":"123"}'

line "5) POST /users/signup duplicate email  → 409"
show -X POST "$BASE/users/signup" -H 'Content-Type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}"

line "6) POST /users/login (correct)  → 200 + access & refresh tokens"
LOGIN=$(curl -s -X POST "$BASE/users/login" -H 'Content-Type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}")
echo "$LOGIN"
TOKEN=$(printf '%s' "$LOGIN" | field token)
REFRESH=$(printf '%s' "$LOGIN" | field refreshToken)

line "6b) POST /users/refresh  → 200, new access token"
show -X POST "$BASE/users/refresh" -H 'Content-Type: application/json' \
  -d "{\"refreshToken\":\"$REFRESH\"}"

line "6c) GET /users/me  → 200, own profile (no secrets)"
show "$BASE/users/me" -H "Authorization: Bearer $TOKEN"

line "7) login wrong password  → 401 'Invalid credentials'"
show -X POST "$BASE/users/login" -H 'Content-Type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"wrongpass\"}"

line "7b) login unknown email  → SAME 401 (no account enumeration)"
show -X POST "$BASE/users/login" -H 'Content-Type: application/json' \
  -d '{"email":"nobody@example.com","password":"supersecret"}'

line "8) NoSQL-injection attempt on login  → 400, not a bypass"
show -X POST "$BASE/users/login" -H 'Content-Type: application/json' \
  -d '{"email":{"$gt":""},"password":"x"}'

line "9) GET /orders no token  → 401 'Auth Failed'"
show "$BASE/orders"

line "10) GET /orders bad token  → 401 'Invalid token'"
show "$BASE/orders" -H 'Authorization: Bearer not.a.real.token'

line "11) POST /products as customer  → 403 (catalog writes are admin-only)"
show -X POST "$BASE/products" -H "Authorization: Bearer $TOKEN" \
  -F "name=Coffee Mug" -F "price=12.50"

line "12) Provision an admin (seed script) and log in"
(cd "$ROOT" && ADMIN_EMAIL="$ADMIN_EMAIL" ADMIN_PASSWORD="$ADMIN_PASSWORD" \
  node scripts/seed-admin.js) || echo "(seed-admin failed — is the DB reachable?)"
ADMIN_LOGIN=$(curl -s -X POST "$BASE/users/login" -H 'Content-Type: application/json' \
  -d "{\"email\":\"$ADMIN_EMAIL\",\"password\":\"$ADMIN_PASSWORD\"}")
ADMIN_TOKEN=$(printf '%s' "$ADMIN_LOGIN" | field token)

line "13) POST /products as admin  → 201, price coerced, stock 100"
show -X POST "$BASE/products" -H "Authorization: Bearer $ADMIN_TOKEN" \
  -F "name=Coffee Mug" -F "price=12.50" -F "stock=100"

line "14) POST /products negative price (admin)  → 400 (validation)"
show -X POST "$BASE/products" -H "Authorization: Bearer $ADMIN_TOKEN" \
  -F "name=Bad" -F "price=-5"

PID=$(curl -s "$BASE/products" | field id)

line "14b) PATCH /products/:id/stock (admin)  → 200, available set to 50"
show -X PATCH "$BASE/products/$PID/stock" -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' -d '{"available":50}'

line "14c) POST /coupons (admin)  → 201, 10% coupon SAVE10"
show -X POST "$BASE/coupons" -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"code":"SAVE10","type":"percentage","value":10}'

line "15) POST /cart/items (customer)  → 201, item added"
show -X POST "$BASE/cart/items" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d "{\"productID\":\"$PID\",\"quantity\":2}"

line "15b) POST /cart/coupon (customer)  → 200, discount applied"
show -X POST "$BASE/cart/coupon" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"code":"SAVE10"}'

line "16) GET /cart  → 200, priced with subtotal/discount/grandTotal"
show "$BASE/cart" -H "Authorization: Bearer $TOKEN"

line "17) POST /orders (checkout)  → 201, order from cart"
ORDER=$(curl -s -X POST "$BASE/orders" -H "Authorization: Bearer $TOKEN")
echo "$ORDER"
ORDER_ID=$(printf '%s' "$ORDER" | field _id)

line "18) GET /orders with token  → 200, lists the order"
show "$BASE/orders" -H "Authorization: Bearer $TOKEN"

line "19) POST /payments (create intent)  → 201, clientSecret returned"
PAY=$(curl -s -X POST "$BASE/payments" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d "{\"orderID\":\"$ORDER_ID\"}")
echo "$PAY"
INTENT_ID=$(printf '%s' "$PAY" | field intentId)
PAYMENT_ID=$(printf '%s' "$PAY" | field _id)

line "20) POST /payments/webhook succeeded  → 200, order becomes paid"
show -X POST "$BASE/payments/webhook" -H "x-webhook-signature: $WEBHOOK_SECRET" \
  -H 'Content-Type: application/json' \
  -d "{\"intentId\":\"$INTENT_ID\",\"type\":\"payment.succeeded\"}"

line "21) GET /orders/:id  → 200, status now 'paid'"
show "$BASE/orders/$ORDER_ID" -H "Authorization: Bearer $TOKEN"

line "22) POST /payments/:id/refund (admin)  → 200, order refunded"
show -X POST "$BASE/payments/$PAYMENT_ID/refund" -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' -d '{"reason":"smoke test"}'

line "22b) POST /products/:id/reviews (customer)  → 201, verified purchase"
show -X POST "$BASE/products/$PID/reviews" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"rating":5,"body":"Great mug"}'

line "22c) GET /products/:id/reviews  → 200, lists the review"
show "$BASE/products/$PID/reviews"

line "22d) POST /wishlist/items (customer)  → 201, product added"
show -X POST "$BASE/wishlist/items" -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d "{\"productID\":\"$PID\"}"

line "22e) GET /admin/reports/sales (admin)  → 200, revenue summary"
show "$BASE/admin/reports/sales" -H "Authorization: Bearer $ADMIN_TOKEN"

line "23) GET /products/not-a-valid-id  → 400 (CastError mapping)"
show "$BASE/products/not-a-valid-id"

line "24) DELETE another user's id  → 403 'Not authorized'"
show -X DELETE "$BASE/users/64b7f0f0f0f0f0f0f0f0f0f0" -H "Authorization: Bearer $TOKEN"

line "25) DELETE own account (cleanup)  → 200"
show -X DELETE "$BASE/users/$USER_ID" -H "Authorization: Bearer $TOKEN"

echo
echo "Done."
