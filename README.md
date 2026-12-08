# Sasto Bazaar

A full-stack e-commerce platform for Nepal with a customer storefront, an admin dashboard and an AI assistant. Built with Django REST Framework and Next.js. Payment is Cash on Delivery only.

> Portfolio project by Ram. Replace this line with your name and links (GitHub, LinkedIn, live demo).

## Screenshots

Add screenshots to a `docs/` folder and link them here.

| Storefront | Checkout | Admin dashboard | AI assistant |
|---|---|---|---|
| `docs/home.png` | `docs/checkout.png` | `docs/admin.png` | `docs/assistant.png` |

## Features

### Customer storefront
- Product listing with category and brand filters, search, product detail pages with image gallery, variants, stock status, key features, description and "You may also like" suggestions
- Cart with stock checks and variant support; wishlist and recently viewed (stored in the browser)
- Three-step checkout: contact and saved addresses, delivery method, review and place order
- Coupons (percentage or fixed) applied and removed at checkout, with clear validation messages
- Orders: unique order numbers, confirmation page, order history, status timeline, payment status, and cancellation while an order is Pending or Confirmed
- Customer dashboard: profile, change password, address book, recent orders, wishlist, settings
- Product reviews and ratings (1 to 5 stars) with rating distribution, verified-purchase badge, one review per product, edit and delete your own review

### Admin dashboard (`/admin`, staff only)
- Overview: revenue, orders, customers, products, pending orders, low stock, recent orders, best sellers, charts, monthly revenue
- Products: create, edit, delete, multiple images, variations, stock, activate and deactivate, key features
- Categories and brands
- Orders: search and filter, status updates with notes, cancellation, status history
- Customers: list, search, profile and orders, activate and deactivate
- Inventory: stock levels, low-stock alerts, movement history, reports and manual adjustments
- Coupons: create, edit, usage list, performance cards, per-customer and total limits, date range, minimum purchase, maximum discount
- Reviews: approve, reject, remove, filter by product and rating
- AI assistant monitor: conversations, refund and cancellation requests, decisions, live agent activity

### AI assistant (Groq)
- **Shopping assistant** (floating "Ask AI" button): understands requests such as "a gift under Rs. 2000", searches the real catalogue and returns product cards with photo, price, features, description and rating. It can only recommend products its search returned, and it answers store policy questions. Without an API key it falls back to a plain keyword search.
- **Support agent "Maya"** (on every order page): answers questions about the customer's own order and the store policies. Refund and cancellation requests are escalated to a **manager agent**, which may consult a **risk agent** for fraud signals. Approved cancellations really cancel the order, return stock and release the coupon.
- Policy rules (cancel only while Pending or Confirmed, refunds only within the allowed window after delivery) are enforced in code, so the model cannot override them.
- Every agent step is logged and shown to staff in the admin monitor.

## Tech stack

| Layer | Technology |
|---|---|
| Backend | Python, Django 6, Django REST Framework, SimpleJWT, django-cors-headers, Pillow |
| Database | PostgreSQL 16 (SQLite fallback for quick local dev) |
| Cache | Redis 7 (catalogue and dashboard caching, shared rate limits) |
| Deployment | Docker Compose: nginx, Next.js, Django + gunicorn, PostgreSQL, Redis |
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Redux Toolkit, lucide-react |
| AI | Groq API (OpenAI-compatible, tool calling), plain-Python policy retrieval |

## Project structure

```
sasto-bazaar/
├── backend/                 Django project (manage.py lives here)
│   ├── backend/             settings, root urls
│   ├── store/               products, cart, checkout, orders, reviews, coupons, admin API
│   │   ├── models.py        data models
│   │   ├── services.py      order placement, stock, coupon and status logic (transactional)
│   │   ├── shop_views.py    customer API
│   │   ├── admin_views.py   staff API
│   │   └── tests.py
│   ├── assistant/           AI agents, tools, recommender, policy knowledge, admin monitor
│   │   └── knowledge/       store policies as Markdown (edit to match your business)
│   ├── Dockerfile, docker-entrypoint.sh
│   └── requirements.txt
├── frontend/                Next.js app
    └── src/
        ├── app/(shop)/      storefront and customer account pages
        ├── app/admin/       admin dashboard pages
        ├── components/      UI, checkout, reviews, assistant, admin components
        ├── store/           Redux slices
        └── utils/ hooks/    API client with token refresh, formatting, shared hooks
├── nginx/default.conf       single-origin routing for the Docker setup
├── docker-compose.yml
└── .env.example
```

## Run with Docker (recommended)

Needs Docker with the Compose plugin. Everything (site, API, PostgreSQL, Redis, nginx) starts with one command.

```bash
cp .env.example .env        # then edit it: set POSTGRES_PASSWORD, DJANGO_SECRET_KEY, optional GROQ_API_KEY
docker compose up -d --build
```

Open `http://localhost:8080`. The backend container waits for PostgreSQL, applies migrations, collects static files and (if `DJANGO_SUPERUSER_USERNAME` / `DJANGO_SUPERUSER_PASSWORD` are set) creates the first admin.

| Address | What |
|---|---|
| `/` | Storefront |
| `/admin` | Staff dashboard (Next.js) |
| `/django-admin/` | Django's built-in admin |
| `/api/health/` | Health check (database required, cache reported) |

Useful commands:

```bash
docker compose logs -f backend
docker compose exec backend python manage.py createsuperuser
docker compose down            # stop, keep data
docker compose down -v         # stop and DELETE database, media, static volumes
```

### How Redis is used

- Cached: product list/detail/related, categories, brands, checkout options, and the admin dashboard (30 s). Responses carry `X-Cache: HIT` or `MISS`.
- Invalidation: catalogue keys include a version token that changes whenever a product, image, variant, category, brand, delivery method or review changes, or stock moves (after the transaction commits). No stale lists after an edit.
- Never cached: carts, orders, profiles, anything per user.
- Also stores API rate-limit counters so limits are shared across gunicorn workers.
- Redis is optional at runtime: if it goes down the site keeps working (slower) and recovers by itself.

### Moving existing SQLite data into PostgreSQL

```bash
# 1. in the old setup (SQLite), export
python manage.py dumpdata --natural-foreign --natural-primary \
  -e contenttypes -e auth.permission -e admin.logentry -e sessions --indent 1 -o data.json
# 2. in Docker, copy it in and load
docker compose cp data.json backend:/tmp/data.json
docker compose exec backend python manage.py loaddata /tmp/data.json
# 3. copy old uploaded images into the media volume
docker compose cp ./media/. backend:/app/media/
```

### HTTPS

Put a TLS terminator in front (Caddy, Cloudflare, or certbot on the host proxying to port 8080) and set `CSRF_TRUSTED_ORIGINS=https://your-domain` and `DJANGO_ALLOWED_HOSTS=your-domain` in `.env`.

## Getting started (without Docker)

### Requirements
- Python 3.12 or newer
- Node.js 20.9 or newer (64-bit)

### 1. Backend
```bash
cd backend
python -m venv venv
venv\Scripts\activate            # Windows   (macOS/Linux: source venv/bin/activate)
pip install -r requirements.txt
python manage.py migrate
python manage.py createsuperuser # this account can open the admin dashboard
python manage.py runserver
```
The API runs at http://127.0.0.1:8000.

Create a `.env` file next to `manage.py` (see `.env.example`):
```
GROQ_API_KEY=your_key_here
GROQ_MODEL=openai/gpt-oss-120b
```
Check the AI connection with `python manage.py check_ai`.

### 2. Frontend
```bash
cd frontend
npm install
```
Create `.env.local`:
```
NEXT_PUBLIC_DJANGO_BASE_URL=http://127.0.0.1:8000
```
```bash
npm run dev
```
Open http://localhost:3000.

### 3. Open the admin dashboard
Log in at `/login` with the superuser account. Staff users are redirected to `/admin`. You can also visit `/admin` directly.

## Configuration

Backend environment variables:

| Variable | Default | Purpose |
|---|---|---|
| `DJANGO_SECRET_KEY` | insecure dev key | Set a long random value in production |
| `DJANGO_DEBUG` | `True` | Set `False` in production |
| `DJANGO_ALLOWED_HOSTS` | empty | Comma-separated hosts |
| `CORS_ALLOWED_ORIGINS` | localhost:3000 | Frontend origins allowed to call the API |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT` | unset | When `POSTGRES_DB` is set, PostgreSQL is used; otherwise SQLite |
| `DB_NAME` | `ecommerce_db` | SQLite file name (fallback only) |
| `REDIS_URL` | unset | Enables Redis caching; unset uses in-process memory cache |
| `CSRF_TRUSTED_ORIGINS` | empty | https origins for the Django admin login |
| `DJANGO_BEHIND_PROXY` | off | Trust `X-Forwarded-Proto/Host` from nginx |
| `GROQ_API_KEY` | empty | Enables the AI assistant |
| `GROQ_MODEL` | `openai/gpt-oss-120b` | Any Groq model that supports tool calling |
| `REFUND_WINDOW_DAYS` | `30` | Standard refund window after delivery |
| `REFUND_DAMAGED_WINDOW_DAYS` | `90` | Window for damaged or defective items |
| `STORE_NAME` | `Sasto Bazaar` | Name used by the assistant |
| `REVIEW_AUTO_APPROVE` | `False` | New reviews wait for admin approval |
| `ASSISTANT_CHAT_RATE`, `ASSISTANT_RECOMMEND_RATE` | `20/min` | Rate limits for the AI endpoints |

Frontend: `NEXT_PUBLIC_DJANGO_BASE_URL` is the backend address. Leave it empty in Docker (same origin via nginx). It is baked in at build time, so rebuild the frontend image after changing it.

## Business rules

- **Payment:** Cash on Delivery only. Marking an order Delivered marks it Paid.
- **Order statuses:** Pending → Confirmed → Processing → Shipped → Delivered, with Cancelled possible before Shipped. Steps cannot be skipped.
- **Customer cancellation:** only while Pending or Confirmed.
- **On cancellation:** stock is returned, the coupon use is released and payment becomes Cancelled.
- **Totals:** subtotal, discount, shipping and total are always calculated on the server. The browser never sends prices.
- **Stock:** guarded atomic updates prevent overselling, and every change is recorded as a stock movement.
- **Duplicate orders:** a client idempotency key plus a unique database constraint make a double click safe.
- **Reviews:** one review per customer per product. A verified-purchase badge needs a delivered order. Editing a review sends it back for moderation.
- **Refunds:** within 30 days of delivery for unused items, up to 90 days for damaged or defective items. Sale items are exchange only. Edit `backend/assistant/knowledge/*.md` to change the policy text.

## API overview

All routes are under `/api/`. Admin routes require an active staff user and are enforced on the server.

| Area | Endpoints |
|---|---|
| Auth | `token/`, `token/refresh/`, `register/`, `auth/me/`, `auth/change-password/` |
| Catalogue | `products/`, `products/<id>/`, `products/<id>/related/`, `categories/`, `brands/` |
| Reviews | `products/<id>/reviews/`, `reviews/<id>/` |
| Cart | `cart/`, `cart/add/`, `cart/update/`, `cart/remove/` |
| Checkout and orders | `addresses/`, `checkout/options/`, `checkout/quote/`, `orders/`, `orders/<number>/`, `orders/<number>/cancel/` |
| AI | `assistant/recommend/`, `assistant/orders/<number>/chat/` |
| Admin | `admin/dashboard/`, `admin/products/`, `admin/categories/`, `admin/brands/`, `admin/orders/`, `admin/customers/`, `admin/inventory/`, `admin/coupons/`, `admin/reviews/`, `admin/assistant/*` |

## Testing

```bash
cd backend
python manage.py test        # 77 tests: cart, checkout, stock, coupons, permissions, reviews, AI agents
```
The AI tests use a scripted fake model, so they need no network or API key.

```bash
cd frontend
npm run lint
npx tsc --noEmit
npm run build
```

## Security notes

- JWT authentication with automatic refresh; every `/api/admin/*` route needs an active staff account.
- Customers can only read and change their own orders, addresses and conversations.
- The AI tools are scoped to the signed-in customer; the model cannot choose which order or user it sees.
- AI endpoints are rate limited, and inputs are length-limited.
- Never commit `.env`, `.env.local` or a real database. The `.gitignore` in this repository excludes them.

## Deployment

The backend runs on a VPS with gunicorn, nginx and systemd. Set `DJANGO_DEBUG=False`, a real `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS`, and `CORS_ALLOWED_ORIGINS` to your frontend URL. Set `DJANGO_BEHIND_PROXY=1` when serving behind nginx, and serve `/media/` and `/static/` from nginx. The Docker setup above does all of this for you and is the simplest way to deploy on a VPS.

## Known limitations

- The Docker images could not be built in the authoring sandbox. The compose file validates, and the backend ran natively with gunicorn against PostgreSQL 16 and Redis 7 (full test suite and concurrency tests pass). Report any image build issue.
- The wishlist and recently viewed items are stored in the browser, not the database.
- Delivery has no live carrier tracking; the timeline shows status changes made by staff.
- Refund and cancellation decisions by the AI manager cannot be overridden from the admin screen yet. Pending requests can be handled manually in Django's built-in admin at `/django-admin/` (for example `http://127.0.0.1:8000/django-admin/`).

## Roadmap

- PostgreSQL and Docker setup
- Email notifications for order updates
- Approve and deny buttons for pending AI requests
- Local payment gateways (eSewa, Khalti)

## License

Add a license, for example MIT.
