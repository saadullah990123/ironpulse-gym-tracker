# IronPulse Gym Management System

A complete, production-quality **Gym Management System** built with **Python Flask**, **MySQL (`mysql-connector-python` connection pool)**, **HTML5 / CSS3 / Vanilla JavaScript**, **Chart.js**, and **Twilio WhatsApp API**. Designed both for commercial gym operations (white-label configurable gym name, logo, and currency) and for university **Database Management Systems (DBMS)** presentations & viva examinations.

Developed by **Saad Ullah**.

---

## Project Structure

```text
├── app.py                  # Flask application, MySQL pool, transactions, JSON APIs, Twilio webhook
├── schema.sql              # Complete MySQL DDL, constraints, indexes, views, triggers, procedure, DCL, seed data
├── queries_for_viva.sql    # 12 documented SQL queries for university DBMS viva defense
├── requirements.txt        # Python dependencies
├── .env.example            # Environment variable template (DB, Flask, Twilio)
├── templates/              # Jinja2 HTML5 templates (base, dashboard, members, member_detail, trainers, attendance, payments, settings, login, checkin, 404, 500)
└── static/
    ├── css/style.css       # Mobile-first responsive CSS with Light & Dark mode variables
    └── js/
        ├── app.js          # CSRF-safe fetch wrapper, toasts, modals, theme toggle, lazy Chart.js loader
        ├── dashboard.js    # Dashboard KPIs, Monthly Revenue bar chart, Top 5 Defaulters, WhatsApp broadcast
        ├── members.js      # Search/filter/pagination, 1-click fee toggle, trainer fee calculation, delete modal
        └── member_detail.js# BMI & category, weight progress line chart, weight logging, 5-meal diet plan
```

---

## Setup & Installation Steps

### 1. Create Database & Import `schema.sql`

Make sure MySQL Server 8.0+ is running, then run:

```bash
mysql -u root -p < schema.sql
```

This creates:
- Database `gym_management_db`
- All 8 tables (`admins`, `gym_settings`, `trainers`, `members`, `attendance`, `payments`, `weight_logs`, `message_logs`)
- Indexes on `phone`, `fee_status`, `status`, `payment_date`, and `attendance_date`
- Views (`monthly_revenue`, `pending_fees`), Triggers (`trg_after_payment_insert`, `trg_after_payment_update`), and Stored Procedure (`record_payment`)
- Least-privilege MySQL user `'gym_app'@'localhost'` (`SELECT, INSERT, UPDATE, DELETE, EXECUTE`)
- Seed data: 1 admin, 3 trainers, 12 members, multi-year payments (2024–2026), attendance logs, and weight logs.

> **Default Admin Login (Demo Seed):**  
> Username: `admin`  
> Password: `admin123`  
> *(Change this immediately after signing in under **Settings -> Change Admin Password**.)*

### 2. Configure Python Environment

```bash
python3 -m venv venv
source venv/bin/activate        # On Windows: venv\Scripts\activate
pip install -r requirements.txt
```

### 3. Set Environment Variables

Copy `.env.example` to `.env` and fill in your credentials:

```bash
cp .env.example .env
```

Required variables:
```env
FLASK_SECRET_KEY="generate-a-long-random-hex-string"
DB_HOST="localhost"
DB_PORT="3306"
DB_USER="gym_app"
DB_PASSWORD="GymApp_Secure#2026"
DB_NAME="gym_management_db"
DB_POOL_SIZE="10"
```

### 4. Run the Application

```bash
python app.py
```

Open `http://localhost:5000` in your browser.  
Member self-check-in kiosk is available at `http://localhost:5000/checkin`.

---

## Twilio WhatsApp Setup & Webhook Guide

1. Create a Twilio account and activate the **Twilio WhatsApp Sandbox** (or your approved WhatsApp sender).
2. Add your credentials to `.env`:
   ```env
   TWILIO_ACCOUNT_SID="ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
   TWILIO_AUTH_TOKEN="your_twilio_auth_token"
   TWILIO_WHATSAPP_FROM="whatsapp:+14155238886"
   ADMIN_WHATSAPP_TO="whatsapp:+923001234567"
   ```
   *(If `TWILIO_ACCOUNT_SID` or `TWILIO_AUTH_TOKEN` is left blank, the app safely prints personalized WhatsApp messages to the server console and logs them in `message_logs` with `delivery_status = 'Console Logged'`.)*
3. Expose your local Flask server to the internet during testing using `ngrok`:
   ```bash
   ngrok http 5000
   ```
4. In the Twilio Console under **Messaging -> Settings -> WhatsApp Sandbox Settings**, set **"When a message comes in"** (`POST`) to:
   ```text
   https://<your-ngrok-domain>/whatsapp
   ```
5. Click **"Send message to all members"** in the Dashboard top bar. When a member replies `YES`, they remain `Active`; when they reply `NO`, `/whatsapp` marks them as `Left` and alerts the admin.

---

## How to Present This in Class (DBMS Viva Guide)

### 1. Text-Based Entity-Relationship (ER) Diagram

```text
+---------------+          +--------------------+          +------------------+
|   trainers    |          |      members       |          |    attendance    |
+---------------+          +--------------------+          +------------------+
| PK id         |1       N | PK id              |1       N | PK id            |
|    name       |----------< FK trainer_id      |----------< FK member_id     |
| UQ phone      | ON DEL   | UQ phone           | ON DEL   |    attendance_dt |
|    speciality | SET NULL |    monthly_fee     | CASCADE  |    check_in_time |
|    monthly_fee|          |    trainer_fee     |          |    source        |
|    capacity   |          |    fee_status      |          | UQ(member_id,dt) |
+---------------+          |    status          |          +------------------+
                           +--------------------+
                             |1       |1       |1
                             |        |        |
             ON DEL CASCADE  |        |        | ON DEL CASCADE
                             v N      v N      v N
                  +-------------+ +-------------+ +--------------+
                  |  payments   | | weight_logs | | message_logs |
                  +-------------+ +-------------+ +--------------+
                  | PK id       | | PK id       | | PK id        |
                  | FK member_id| | FK member_id| | FK member_id |
                  |    pay_date | |    weight_kg| |    direction |
                  |    amount   | |    log_date | |    body      |
                  |    method   | |    notes    | |    status    |
                  |    status   | +-------------+ +--------------+
                  +-------------+

Independent System Tables:
- admins (id, username [UQ], password_hash, role)
- gym_settings (id, gym_name, tagline, logo_url, logo_initials, currency_symbol)
```

**Cardinalities & Referential Actions:**
- `trainers (1) ─── (N) members`: `ON DELETE SET NULL` (removing a trainer keeps member accounts intact).
- `members (1) ─── (N) attendance`, `payments`, `weight_logs`, `message_logs`: `ON DELETE CASCADE` (deleting a member cleanly removes all dependent child records inside a transaction).

---

### 2. Top 10 Most Likely Viva Questions & Answers

1. **Why did you use `ON DELETE CASCADE` on `attendance`, `payments`, and `weight_logs`, but `ON DELETE SET NULL` on `members.trainer_id`?**  
   *Answer:* Attendance, payment history, and weight logs are weak/dependent records of a specific member—if a member leaves and is deleted, orphan logs serve no purpose, so `CASCADE` deletes them atomically. In contrast, if a trainer resigns (`DELETE FROM trainers`), we should NOT delete the paying gym members; `SET NULL` simply unassigns their trainer while preserving their membership and billing history.

2. **How do you prevent a member from marking attendance twice on the same day?**  
   *Answer:* At the database level, `attendance` defines a composite unique constraint `UNIQUE KEY uq_member_daily_attendance (member_id, attendance_date)`. Even if two requests arrive simultaneously, MySQL guarantees at most one row per member per calendar day.

3. **Why use a MySQL transaction when recording a payment or deleting a member?**  
   *Answer:* Recording a payment modifies multiple tables (`INSERT INTO payments` and `UPDATE members` for `fee_status` and `due_date`). Wrapping them in `START TRANSACTION ... COMMIT` with `ROLLBACK` on error guarantees **Atomicity**—either both updates succeed together or neither takes effect, preventing inconsistent financial states.

4. **What is the difference between a Trigger and a Stored Procedure in your schema?**  
   *Answer:* Our stored procedure `record_payment(member_id, amount, method)` is called explicitly when we want to execute a multi-step payment transaction (including `SAVEPOINT` and `EXIT HANDLER`). Our triggers (`trg_after_payment_insert`, `trg_after_payment_update`) fire automatically whenever a row is inserted or updated in `payments`, guaranteeing `members.fee_status` stays synchronized regardless of which query modified `payments`.

5. **Why did you create indexes on `phone`, `fee_status`, and `payment_date`?**  
   *Answer:* Without indexes, searching by phone during self-check-in, filtering defaulters by `fee_status = 'Pending'`, or aggregating monthly revenue by `payment_date` requires a full table scan ($O(n)$). B-Tree indexes reduce lookups to $O(\log n)$ as the gym grows to thousands of records.

6. **What is the purpose of `CREATE USER 'gym_app'` and `GRANT` instead of connecting Flask as `root`?**  
   *Answer:* It enforces the **Principle of Least Privilege**. The Flask app only receives `SELECT, INSERT, UPDATE, DELETE, EXECUTE` on `gym_management_db`—it cannot `DROP` tables, alter schemas, or access other databases on the MySQL server.

7. **How does your schema prevent SQL Injection?**  
   *Answer:* Every query in `app.py` uses parameterized placeholders (`%s`) passed separately to `cursor.execute(sql, params)`. User input is treated strictly as data by the MySQL driver, never concatenated into SQL strings.

8. **Explain your `LEFT JOIN` vs `INNER JOIN` usage.**  
   *Answer:* In the payments ledger, we use `INNER JOIN members` because every payment must belong to a member. In the members directory and trainer reports, we use `LEFT JOIN trainers` and `LEFT JOIN attendance` so members *without* a trainer and trainers *with zero* members still appear in the result set instead of being dropped.

9. **How does the `monthly_revenue` View help the application?**  
   *Answer:* A View is a saved virtual table encapsulating `YEAR()`, `MONTH()`, `DATE_FORMAT()`, `COUNT()`, and conditional `SUM(CASE WHEN ...)` aggregations. It keeps reporting queries clean, reusable, and consistent across dashboards and viva demos.

10. **What Normalization form is your database in?**  
    *Answer:* It satisfies **3rd Normal Form (3NF)**: every table has an atomic primary key (1NF), all non-key columns depend on the entire primary key (2NF), and non-key attributes have no transitive dependencies (3NF)—for example, trainer `speciality` and `capacity` live in `trainers` rather than being duplicated in `members`.
