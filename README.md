# 🚚 Movers Hub

Movers Hub is a full-stack educational project that brings moving companies from across Israel into one place. Customers can browse and filter movers, submit a moving request, compare automatically calculated quotes, and book a real time slot with the mover of their choice. Each mover has their own password-protected account to manage the jobs assigned to them, and a separate administration area gives full control over movers and every order in the system.

🌐 **Live demo:** [https://movershub.onrender.com](https://movershub.onrender.com)

> **Note:** The deployed demo uses SQLite on Render's temporary filesystem. Data may be reset when the service restarts or is redeployed.

## ✨ Main Features

- Home page with quick search, service categories, featured movers, and statistics.
- Mover directory with filtering by service and city, plus sorting by rating, price, or review count.
- Detailed mover profiles with service areas, contact information, and add-on pricing.
- Dynamic quote request form whose fields adapt to the selected moving service.
- Automatic price comparison across matching movers, including a complete cost breakdown.
- **Real scheduling**: each mover has 3 fixed daily time slots (08:00–11:00 / 12:00–15:00 / 16:00–19:00), working Sunday–Thursday only. Booking a slot is transactional, so two customers can never double-book the same mover at the same time.
- **Mover accounts**: admin-issued login lets each mover view the jobs assigned to them (customer name, phone, address, date/time), with cash-only payment noted, and cancel a job — blocked once it's within 24 hours of the scheduled slot.
- **Full admin order control**: edit any field of any order, reassign the mover/date/time freely, cancel any order at any time (overriding the mover's 24-hour rule), or create a booking manually without going through the quote-comparison flow.
- Contact form with messages stored in the database.
- Password-protected admin dashboard with mover CRUD (including issuing mover credentials) and full order management.
- Persistent local SQLite database instead of in-memory mock data.

## 🧱 Technology Stack

- **Runtime:** Node.js
- **Backend:** Express.js
- **Database:** SQLite through `better-sqlite3`
- **Views:** EJS server-side templates
- **Frontend:** Custom CSS and browser JavaScript with full RTL support
- **Authentication:** `express-session` and `bcryptjs`
- **Logging:** Morgan

## 🚀 Running Locally

Install the dependencies and start the server:

```bash
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000).

On the first run, the application automatically creates `data/movers.db` and seeds it with approximately 42 sample movers (each with a login, see below), five service types, four add-on services, and an administrator account.

For automatic restart during development:

```bash
npm run dev
```

To manually add any missing seed data without deleting existing records:

```bash
npm run seed
```

### Environment Variables

Copy `.env.example` to `.env` and update the values as needed:

```env
PORT=3000
SESSION_SECRET=change-this-secret-in-production
ADMIN_USERNAME=admin
ADMIN_PASSWORD=admin123
```

The admin area is available at `/admin`. The default credentials are `admin` / `admin123`; they can be changed with environment variables before the administrator is seeded for the first time.

### Mover Logins

Every mover gets a login by default: **username = their phone number** (exactly as stored, e.g. `051-1000000`), **password = `mover123`** for everyone until an admin changes it. This is issued automatically - on every app startup for any mover missing a login, and immediately whenever an admin creates a mover through **Admin → Movers → New** without typing a custom username/password. Opening **Admin → Movers → Edit** for any mover shows their current username and lets you set a custom username or a new password at any time (leave either field blank to keep the phone-based default).

On a normal restart, existing logins are left untouched. Only if the underlying SQLite file itself is wiped (e.g. Render's free tier resets its filesystem on redeploy) does everything get reseeded from scratch, which puts every mover back on the `mover123` default - that's expected and fine for this stage.

## 📁 Project Structure

```text
movers-hub/
├── src/
│   ├── server.js          # Express configuration and application entry point
│   ├── db.js              # SQLite connection, schema creation, and additive migrations
│   ├── models.js          # Database queries and data transformations
│   ├── pricing.js         # Quote calculation and comparison rules
│   ├── availability.js    # Working days, daily time slots, transactional booking, 24h cancel rule
│   ├── seed.js            # Demo movers (each with a phone-based login), services, admin account
│   ├── constants.js       # Shared city list, time slots, working days
│   ├── middleware/
│   │   ├── requireAdmin.js
│   │   └── requireMover.js
│   ├── routes/
│   │   ├── pages.js       # Public pages, order workflow, and slot booking
│   │   ├── api.js         # JSON endpoints for live filtering and form options
│   │   ├── admin.js       # Admin auth, mover CRUD + credentials, full order control
│   │   └── mover.js       # Mover auth and their job dashboard/cancellation
│   └── views/             # EJS templates (includes views/mover/ and admin/order-form.ejs)
├── public/
│   ├── css/style.css
│   └── js/main.js
└── data/movers.db         # Created automatically and excluded from Git
```

## 🧑‍💼 Use-Case Diagram

```mermaid
flowchart LR
    Customer([Customer])
    Mover([Mover])
    Admin([Administrator])

    subgraph System[Movers Hub]
        Browse[Browse and filter movers]
        Profile[View mover profiles]
        Request[Submit a moving request]
        Compare[Compare generated quotes]
        Choose[Choose a mover + book a time slot]
        Contact[Send a contact message]

        MoverLogin[Log in to mover area]
        ViewJobs[View assigned jobs + customer contact info]
        CancelJob["Cancel a job (blocked within 24h)"]

        Login[Log in to admin area]
        Dashboard[View dashboard]
        Manage[Create, update, and delete movers + issue credentials]
        Orders[Edit, cancel, or manually create any order]
    end

    Customer --> Browse
    Customer --> Profile
    Customer --> Request
    Customer --> Compare
    Customer --> Choose
    Customer --> Contact

    Mover --> MoverLogin
    MoverLogin --> ViewJobs
    ViewJobs --> CancelJob

    Admin --> Login
    Login --> Dashboard
    Dashboard --> Manage
    Dashboard --> Orders
```

## 🔄 Quote Activity Diagram

```mermaid
flowchart TD
    Start([Customer opens quote form]) --> Select[Select service, size, route, floors, and add-ons]
    Select --> PickDate[Pick a move date]
    PickDate --> DateCheck{Date is Sunday-Thursday?}
    DateCheck -- No --> DateError[Reject: not a working day]
    DateError --> PickDate
    DateCheck -- Yes --> Submit[Submit customer and move details]
    Submit --> Validate{Required fields valid?}
    Validate -- No --> Errors[Display validation errors]
    Errors --> Select
    Validate -- Yes --> Save[Create order with new status]
    Save --> Existing{Quotes already stored?}
    Existing -- Yes --> Load[Load stored quotes]
    Existing -- No --> Match[Find movers offering the requested service]
    Match --> Region{At least three regional matches?}
    Region -- Yes --> Regional[Use regional movers]
    Region -- No --> All[Use all movers offering the service]
    Regional --> Calculate[Calculate a quote for each mover]
    All --> Calculate
    Calculate --> Persist[Save quote breakdowns and mark order matched]
    Persist --> Load
    Load --> Availability[For each mover, compute free time slots on the requested date]
    Availability --> Sort[Sort quotes from lowest to highest]
    Sort --> Results[Display up to ten quotes, each with its open slots]
    Results --> Decision{Customer picks a mover + slot?}
    Decision -- No --> End([Comparison remains available])
    Decision -- Yes --> Recheck{Slot still free?}
    Recheck -- No, taken by someone else --> SlotError[Show error, comparison reloads]
    SlotError --> Results
    Recheck -- Yes --> Book[Atomically book the slot: set mover, date, time, status = confirmed]
    Book --> End
```

## 📅 Order Status Lifecycle & Cancellation Rules

```mermaid
stateDiagram-v2
    [*] --> new: Order submitted
    new --> matched: Quotes generated
    matched --> confirmed: Customer books a mover + slot
    confirmed --> cancelled: Mover cancels (only if >= 24h before the slot)
    confirmed --> cancelled: Admin cancels (any time, no restriction)
    matched --> cancelled: Admin cancels directly
    cancelled --> [*]
    confirmed --> [*]
```

Cancellation is asymmetric by design: a **mover** can only cancel a confirmed job while more than 24 hours remain before its scheduled time slot (checked with `availability.canCancel`, enforced server-side on `POST /mover/orders/:id/cancel`, not just hidden in the UI). An **admin** can cancel any order at any time, bypassing that rule, and can also edit or manually recreate any order (`POST /admin/orders/:id/edit`, `POST /admin/orders/new`).

## 🧩 Class Diagram

This diagram represents the main application modules and their responsibilities. The project uses modules and plain objects rather than JavaScript classes.

```mermaid
classDiagram
    class Server {
        +configureMiddleware()
        +mountRoutes()
        +listen(PORT)
    }
    class PagesRouter {
        +showHome()
        +listMovers()
        +showMover()
        +submitOrder()
        +showQuoteResults()
        +chooseMoverAndSlot()
        +submitContactMessage()
    }
    class ApiRouter {
        +filterMovers()
        +getHomeSizeOptions()
    }
    class AdminRouter {
        +login()
        +logout()
        +showDashboard()
        +manageMovers()
        +issueMoverCredentials()
        +listOrders()
        +editOrder()
        +cancelOrder()
        +createOrderManually()
    }
    class MoverRouter {
        +login()
        +logout()
        +showAssignedJobs()
        +cancelJob()
    }
    class Models {
        +listMovers(filters)
        +getMoverById(id)
        +createMover(data)
        +updateMover(id, data)
        +deleteMover(id)
        +getMoverByUsername(username)
        +createOrder(data)
        +generateQuotesForOrder(order)
        +chooseMoverForOrder(orderId, moverId, date, slot)
        +listOrdersForMover(moverId)
        +moverCancelOrder(orderId, moverId, reason)
        +adminCancelOrder(orderId, reason)
        +adminUpdateOrder(orderId, data)
        +adminCreateOrder(data)
        +getAdminByUsername(username)
    }
    class PricingEngine {
        +getHomeSizeOptions(serviceType)
        +basePriceFor(serviceType, size)
        +roomFactorFor(serviceType, size)
        +computeQuote(mover, order, addons)
    }
    class AvailabilityEngine {
        +isWorkingDay(date)
        +getAvailableSlots(moverId, date)
        +bookSlot(orderId, moverId, date, slot)
        +canCancel(order)
    }
    class SQLiteDatabase {
        +prepare(sql)
        +exec(sql)
        +pragma(setting)
    }

    Server --> PagesRouter
    Server --> ApiRouter
    Server --> AdminRouter
    Server --> MoverRouter
    PagesRouter --> Models
    ApiRouter --> Models
    AdminRouter --> Models
    MoverRouter --> Models
    Models --> PricingEngine
    Models --> AvailabilityEngine
    Models --> SQLiteDatabase
    AvailabilityEngine --> SQLiteDatabase
```

## 🗄️ Database Schema

Some array and map values, such as a mover's regions, services, and add-on price overrides, are stored as JSON text in SQLite.

```mermaid
erDiagram
    SERVICE_TYPES {
        TEXT key PK
        TEXT label
        TEXT icon
        TEXT description
        TEXT unit
        INTEGER sort_order
    }
    ADDON_SERVICES {
        TEXT key PK
        TEXT label
        TEXT icon
        TEXT description
        INTEGER default_price
        TEXT unit
        INTEGER sort_order
    }
    MOVERS {
        INTEGER id PK
        TEXT name
        TEXT city
        TEXT regions_json
        TEXT phone
        TEXT email
        INTEGER founded_year
        TEXT services_json
        TEXT addon_prices_json
        REAL price_factor
        REAL rating
        INTEGER reviews_count
        INTEGER verified
        TEXT username UK "nullable, set by admin"
        TEXT password_hash "nullable, bcrypt"
        TEXT created_at
    }
    ORDERS {
        INTEGER id PK
        TEXT customer_name
        TEXT phone
        TEXT email
        TEXT service_type
        TEXT home_size
        TEXT from_city
        TEXT to_city
        TEXT move_date
        TEXT time_slot "morning | noon | evening"
        INTEGER floor_from
        INTEGER floor_to
        INTEGER has_elevator
        TEXT addons_json
        TEXT status "new | matched | confirmed | cancelled"
        INTEGER chosen_mover_id FK
        TEXT payment_method "cash only, for now"
        TEXT cancelled_at
        TEXT cancelled_by "mover | admin"
        TEXT cancellation_reason
        TEXT created_at
    }
    ORDER_QUOTES {
        INTEGER id PK
        INTEGER order_id FK
        INTEGER mover_id FK
        INTEGER base_price
        INTEGER addons_price
        INTEGER travel_price
        INTEGER total_price
        TEXT breakdown_json
        TEXT created_at
    }
    ADMIN_USERS {
        INTEGER id PK
        TEXT username UK
        TEXT password_hash
    }
    CONTACT_MESSAGES {
        INTEGER id PK
        TEXT name
        TEXT email
        TEXT message
        TEXT created_at
    }

    MOVERS o|--o{ ORDERS : "is selected for"
    MOVERS ||--o{ ORDER_QUOTES : provides
    ORDERS ||--o{ ORDER_QUOTES : receives
```

`orders.service_type`, the values in `movers.services`, and selected add-ons refer logically to service and add-on keys. SQLite foreign keys are defined for selected movers and quote ownership. `movers.username` has a unique index that still permits multiple `NULL` values (SQLite treats each `NULL` as distinct), since most movers don't need a login. Deleting a mover is handled safely in application code: their quotes are removed and any order's `chosen_mover_id` is cleared first, so it can never violate the foreign key.

New columns are added to existing SQLite files via additive `ALTER TABLE` migrations in `db.js` (guarded by `PRAGMA table_info`), so upgrading an already-deployed database never requires dropping data.

## 🏗️ Project Architecture

```mermaid
flowchart TB
    Browser[Browser]

    subgraph ExpressApp[Node.js and Express Application]
        Static[Static CSS and JavaScript]
        Middleware[Body parsing, logging, sessions, and view locals]
        PublicRoutes[Public page routes]
        ApiRoutes[JSON API routes]
        AdminRoutes[Admin routes]
        AdminGuard[requireAdmin middleware]
        MoverRoutes[Mover routes]
        MoverGuard[requireMover middleware]
        Views[EJS view templates]
        Models[Model and query layer]
        Pricing[Pricing engine]
        Availability[Availability engine]
        Seed[Schema initialization and seed process]
    end

    Database[(SQLite movers.db)]

    Browser <-->|HTTP and HTML| Middleware
    Browser <-->|Static assets| Static
    Middleware --> PublicRoutes
    Middleware --> ApiRoutes
    Middleware --> AdminRoutes
    Middleware --> MoverRoutes
    AdminRoutes --> AdminGuard
    MoverRoutes --> MoverGuard
    PublicRoutes --> Views
    AdminRoutes --> Views
    MoverRoutes --> Views
    PublicRoutes --> Models
    ApiRoutes --> Models
    AdminRoutes --> Models
    MoverRoutes --> Models
    Models --> Pricing
    Models --> Availability
    Availability <--> Database
    Models <--> Database
    Seed --> Database
```

## 🔐 Authentication Flow

Customer quote requests never require an account. The admin area and the mover area each require authentication, following the identical pattern shown below (bcrypt-compared password, a role-specific session key, and a matching guard middleware) - just swap `AdminRouter` for `MoverRouter`, `adminUsername` for `moverId`, and `requireAdmin` for `requireMover`.

```mermaid
sequenceDiagram
    actor Admin
    participant Browser
    participant AdminRouter
    participant Models
    participant SQLite
    participant Bcrypt
    participant Session
    participant Guard as requireAdmin

    Admin->>Browser: Enter username and password
    Browser->>AdminRouter: POST /admin/login
    AdminRouter->>Models: getAdminByUsername(username)
    Models->>SQLite: SELECT admin user
    SQLite-->>Models: User and password hash
    Models-->>AdminRouter: Admin record
    AdminRouter->>Bcrypt: compareSync(password, password_hash)

    alt Invalid credentials
        Bcrypt-->>AdminRouter: false
        AdminRouter-->>Browser: 401 and login error
    else Valid credentials
        Bcrypt-->>AdminRouter: true
        AdminRouter->>Session: Save adminUsername
        AdminRouter-->>Browser: Redirect to /admin
        Browser->>Guard: Request protected admin page with session cookie
        Guard->>Session: Check adminUsername
        alt Session is valid
            Guard->>AdminRouter: Continue request
            AdminRouter-->>Browser: Render protected page
        else Session is missing or expired
            Guard-->>Browser: Redirect to /admin/login
        end
    end

    Admin->>Browser: Log out
    Browser->>AdminRouter: POST /admin/logout
    AdminRouter->>Session: Destroy session
    AdminRouter-->>Browser: Redirect to login
```

Passwords are stored as bcrypt hashes for both admins and movers. Sessions use an HTTP cookie with a four-hour lifetime, while session data is maintained by `express-session`. A mover with no `password_hash` (the default for a newly created mover) simply cannot log in until an admin sets credentials for them from the mover-edit screen.

## 💰 Quote Calculation

For each order, the system finds movers that offer the requested service and cover the origin or destination. If fewer than three regional movers match, it expands the comparison to all movers offering that service.

Each quote is composed of:

1. **Base price** determined by service type and move size.
2. **Travel surcharge** for moving between cities or outside the mover's normal service area.
3. **Floor surcharge** when there is no elevator.
4. **Selected add-ons**, such as packing, furniture disassembly and assembly, crane service, or temporary storage.
5. **Mover price factor**, representing each company's relative pricing level.

The total is rounded to the nearest 10, saved with a detailed breakdown, and displayed from lowest to highest. Each listed mover also shows their open time slots for the requested date (see "Order Status Lifecycle & Cancellation Rules" above) - a mover with no open slot on that date is shown as fully booked instead of a "book" action.

## ☁️ Deployment on Render

Create a Render Web Service connected to this repository with:

```text
Build Command: npm install
Start Command: npm start
```

Set `SESSION_SECRET`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD` in Render's environment variables. Render supplies `PORT` automatically.

Because the free Render filesystem is temporary, the SQLite database can be recreated after a restart or deployment. This is acceptable for the current educational demo, but persistent production data would require a persistent disk or an external database.

---

> ⚠️ **Educational/demo project:** Mover names, telephone numbers, reviews, and prices are fictional sample data and do not represent real companies.
