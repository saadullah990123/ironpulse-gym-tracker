<div align="center">

# 💪 IronPulse Fitness

### Gym management system for members, attendance, trainers and fee collection.

Track who is training today, who has paid, who is overdue, and message members on WhatsApp — all from one admin dashboard.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Netlify-00C7B7?style=for-the-badge&logo=netlify&logoColor=white)](https://ironpulse-gym-tracker.netlify.app/)

![Python](https://img.shields.io/badge/Python-3.x-3776AB?style=flat-square&logo=python&logoColor=white)
![Flask](https://img.shields.io/badge/Flask-Backend-000000?style=flat-square&logo=flask&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-Database-4479A1?style=flat-square&logo=mysql&logoColor=white)
![Twilio](https://img.shields.io/badge/Twilio-WhatsApp-F22F46?style=flat-square&logo=twilio&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![React](https://img.shields.io/badge/Demo-React%20%2B%20Vite-61DAFB?style=flat-square&logo=react&logoColor=black)

[**🚀 Live Demo**](https://ironpulse-gym-tracker.netlify.app/)

</div>

---

## 📑 Table of Contents

- [Overview](#-overview)
- [Features](#-features)
- [Screenshots](#-screenshots)
- [Tech Stack](#-tech-stack)
- [Project Structure](#-project-structure)
- [Database Design](#-database-design)
- [How Fees and Payments Work](#-how-fees-and-payments-work)
- [WhatsApp Reminders](#-whatsapp-reminders)
- [Getting Started](#-getting-started)
- [Roadmap](#-roadmap)
- [Author](#-author)

---

## 🔍 Overview

Most small gyms still keep member fees in a notebook and attendance on paper. **IronPulse Fitness** replaces both with a single web app. The owner can see today's collection, the month's revenue and the members who owe money at a glance, mark attendance in one click, record payments, and nudge late members over WhatsApp.

The project is a full-stack **Flask + MySQL** application, with a hosted **React + Vite demo** (seeded with sample data) so anyone can try the interface without installing anything.

---

## ✨ Features

### 📊 Admin Dashboard
- Revenue cards for **today, this month and this year**
- **Pending fees** counter, plus total, active and present-today member counts
- **Monthly revenue chart** comparing total collected against admin-verified amounts
- **Top 5 fee defaulters** with the amount due and how many days overdue
- Dashboard shortcut to message members

### 👥 Members & Trainers
- Member directory with search, detail pages and status (Active / Left)
- Each member has a monthly fee, an optional trainer fee and a fee status
- Trainer profiles with speciality, monthly fee and a **capacity limit**
- Weight logging per member to track progress over time

### 🗓️ Attendance
- Daily attendance sheet with date picker and member filter
- Admin **Mark Present** button, or members check themselves in on the **Self Check-In** page
- Every check-in records the time and whether it came from the admin or the member
- **One check-in per member per day**, enforced by the database
- Monthly attendance count shown beside each member

### 💳 Payments Ledger
- Record cash, bank transfer, card, Easypaisa and JazzCash payments
- Two-step flow: a payment starts as **Paid**, then an admin marks it **Verified**
- Full payment history with date, method, amount and note

### 💬 WhatsApp Messaging
- Fee reminders sent to pending members, and confirmations to verified ones
- A `/whatsapp` webhook handles replies: **YES** keeps the member active, **NO** marks them as left and notifies the admin
- Built-in **webhook simulator** to test replies without a real phone
- Message log showing direction, member, text and delivery status

### ⚙️ Admin & Settings
- Admin login with hashed passwords
- Gym name, tagline, logo and currency symbol are configurable
- Light and dark theme toggle
- Custom 404 and 500 error pages

---

## 🖼️ Screenshots

### Admin Dashboard

<img width="2048" height="4050" alt="ironpulse-gym-tracker netlify app_" src="https://github.com/user-attachments/assets/d111a88c-da18-4981-a2d0-1be65e41afa5" />

### Daily Attendance

<img width="1917" height="962" alt="image" src="https://github.com/user-attachments/assets/56fc1393-9a3f-4e76-b643-dba48906c653" />

### Payments Ledger

<img width="1897" height="902" alt="image" src="https://github.com/user-attachments/assets/cbdae1d1-3812-4a09-a0f2-8769f88d1d73" />

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| **Backend** | Python, Flask |
| **Database** | MySQL |
| **Frontend (app)** | Jinja2 templates, vanilla JavaScript, CSS |
| **Messaging** | Twilio WhatsApp webhook |
| **Hosted demo** | React + TypeScript + Vite with seeded sample data |
| **Demo hosting** | Netlify |

---

## 🗂️ Project Structure

```text
ironpulse-gym-management-system/
├── app.py                    # Flask application: routes, auth, webhook
├── schema.sql                # MySQL schema
├── queries_for_viva.sql      # Sample SQL queries used for project demonstration
├── requirements.txt          # Python dependencies
├── templates/                # Jinja2 pages
│   ├── base.html             #   Shared layout, sidebar and theme toggle
│   ├── login.html
│   ├── dashboard.html
│   ├── members.html
│   ├── member_detail.html
│   ├── attendance.html
│   ├── checkin.html          #   Member self check-in
│   ├── payments.html
│   ├── trainers.html
│   ├── settings.html
│   ├── 404.html
│   └── 500.html
├── static/
│   ├── css/style.css
│   └── js/
│       ├── app.js
│       ├── dashboard.js
│       ├── members.js
│       └── member_detail.js
├── src/                      # React + Vite hosted demo
│   ├── App.tsx
│   ├── main.tsx
│   ├── types.ts
│   ├── index.css
│   ├── components/Charts.tsx
│   └── data/seedData.ts      #   Sample members, payments, attendance
├── index.html                # Vite entry for the demo
├── package.json
├── vite.config.ts
└── tsconfig.json
```

---

## 🗄️ Database Design

The schema has six core tables plus two system tables. Deleting a member removes their attendance, payments, weight logs and messages. Deleting a trainer keeps their members and simply clears the trainer link.

```mermaid
erDiagram
    TRAINERS ||--o{ MEMBERS : "coaches (SET NULL on delete)"
    MEMBERS  ||--o{ ATTENDANCE : "checks in (CASCADE)"
    MEMBERS  ||--o{ PAYMENTS : "pays (CASCADE)"
    MEMBERS  ||--o{ WEIGHT_LOGS : "logs (CASCADE)"
    MEMBERS  ||--o{ MESSAGE_LOGS : "receives (CASCADE)"

    TRAINERS {
        int id PK
        string name
        string phone UK
        string speciality
        decimal monthly_fee
        int capacity
    }
    MEMBERS {
        int id PK
        int trainer_id FK
        string phone UK
        decimal monthly_fee
        decimal trainer_fee
        string fee_status
        string status
    }
    ATTENDANCE {
        int id PK
        int member_id FK
        date attendance_dt
        time check_in_time
        string source
    }
    PAYMENTS {
        int id PK
        int member_id FK
        date pay_date
        decimal amount
        string method
        string status
    }
    WEIGHT_LOGS {
        int id PK
        int member_id FK
        decimal weight_kg
        date log_date
        string notes
    }
    MESSAGE_LOGS {
        int id PK
        int member_id FK
        string direction
        string body
        string status
    }
```

**System tables (standalone)**

| Table | Columns |
|---|---|
| `admins` | `id`, `username` (unique), `password_hash`, `role` |
| `gym_settings` | `id`, `gym_name`, `tagline`, `logo_url`, `logo_initials`, `currency_symbol` |

**Key constraints**
- `UNIQUE (member_id, attendance_dt)` on `attendance` — a member can only be marked present once per day
- `UNIQUE (phone)` on `members` and `trainers`
- `ON DELETE CASCADE` from `members` to attendance, payments, weight logs and message logs
- `ON DELETE SET NULL` from `trainers` to `members`

---

## 💰 How Fees and Payments Work

1. Every member has a **monthly fee**, plus a **trainer fee** if they train with a coach.
2. When a member pays, the admin records a payment. Its status starts as **Paid**.
3. An admin then **verifies** it, and the status changes to **Verified**.
4. Revenue charts compare *Total Collected* with *Admin Verified*, so unconfirmed money is easy to spot.
5. Members who have not paid appear as **Pending** and show up in the **Top 5 Fee Defaulters** list, sorted by days overdue.

---

## 💬 WhatsApp Reminders

IronPulse sends two kinds of messages:

| Situation | Message |
|---|---|
| Fee is pending | A reminder asking the member to deposit it, and to reply **YES** to continue or **NO** to leave |
| Fee is verified or paid | A confirmation asking the member to reply **YES** to stay active or **NO** to leave |

Replies reach the `/whatsapp` webhook (Twilio format):

- **YES** — member stays *Active*
- **NO** — member is marked *Left* and the admin is notified

In the dashboard you can test this without a phone using **Test Twilio /whatsapp Reply**: pick a member, pick YES or NO, and press *Simulate /whatsapp Webhook*. Every message is saved in the **Recent WhatsApp Message Logs** table. In the hosted demo, messages are logged to the console instead of being delivered.

---

## 🚀 Getting Started

### Prerequisites
- Python 3.9+
- MySQL 8+
- Node.js 18+ (only for the React demo)

### Run the Flask app

```bash
# 1. Clone the repository
git clone https://github.com/<your-username>/<your-repo>.git
cd <your-repo>

# 2. Create and activate a virtual environment
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate

# 3. Install dependencies
pip install -r requirements.txt

# 4. Create the database and tables
mysql -u root -p -e "CREATE DATABASE ironpulse;"
mysql -u root -p ironpulse < schema.sql

# 5. Add your MySQL credentials (and Twilio keys, if you use WhatsApp)
#    in the configuration used by app.py

# 6. Start the server
python app.py
```

Then open the address Flask prints in the terminal (usually `http://127.0.0.1:5000`).

### Run the React demo

```bash
npm install
npm run dev        # development server
npm run build      # production build into dist/
```

---

## 🗺️ Roadmap

- [ ] Live WhatsApp delivery through Twilio in production
- [ ] Multiple staff accounts with different roles
- [ ] Export payments and attendance to CSV or PDF
- [ ] Member portal to view their own attendance and fee history
- [ ] Automatic reminders on fee due dates

---

## 👤 Author

**Saad Ullah**

- GitHub: [@saadullah990123](https://github.com/saadullah990123)
- Live demo: [ironpulse-gym-tracker.netlify.app](https://ironpulse-gym-tracker.netlify.app/)

---

<div align="center">

⭐ If this project helped you, consider giving it a star!

**Developed with ❤️ by Saad Ullah**

</div>
