"""
IronPulse Gym Management System - Flask Backend
Production-ready Flask application backed by MySQL connection pooling,
transactional integrity, parameterized SQL, CSRF protection, and Twilio WhatsApp API.
"""

from __future__ import annotations

import os
import re
import secrets
from datetime import date, datetime, timedelta
from functools import wraps
from typing import Any

from dotenv import load_dotenv
from flask import (
    Flask,
    Response,
    abort,
    g,
    jsonify,
    redirect,
    render_template,
    request,
    session,
    url_for,
)
import mysql.connector
from mysql.connector import Error as MySQLError
from mysql.connector import pooling
from werkzeug.security import check_password_hash, generate_password_hash

try:
    from twilio.rest import Client as TwilioClient
    from twilio.request_validator import RequestValidator as TwilioValidator
except ImportError:  # pragma: no cover - optional runtime fallback
    TwilioClient = None
    TwilioValidator = None

load_dotenv()

# ---------------------------------------------------------------------------
# Application Configuration
# ---------------------------------------------------------------------------
app = Flask(__name__)
app.config["SECRET_KEY"] = os.getenv("FLASK_SECRET_KEY") or secrets.token_hex(32)
app.config["PERMANENT_SESSION_LIFETIME"] = timedelta(
    minutes=int(os.getenv("SESSION_TIMEOUT_MINUTES", "240"))
)
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
app.config["SEND_FILE_MAX_AGE_DEFAULT"] = 86400  # Cache static assets for 24h

DEFAULT_GYM_CONFIG = {
    "gym_name": os.getenv("GYM_NAME", "IronPulse Fitness"),
    "tagline": os.getenv("GYM_TAGLINE", "Strength, Conditioning & Performance"),
    "logo_url": os.getenv("GYM_LOGO_URL", ""),
    "logo_initials": os.getenv("GYM_LOGO_INITIALS", "IP"),
    "currency_symbol": os.getenv("GYM_CURRENCY", "Rs"),
}

# ---------------------------------------------------------------------------
# MySQL Connection Pool
# ---------------------------------------------------------------------------
db_pool: pooling.MySQLConnectionPool | None = None


def init_db_pool() -> pooling.MySQLConnectionPool:
    """Initialize a thread-safe MySQL connection pool from environment variables."""
    global db_pool
    if db_pool is None:
        db_pool = pooling.MySQLConnectionPool(
            pool_name="gym_management_pool",
            pool_size=int(os.getenv("DB_POOL_SIZE", "10")),
            pool_reset_session=True,
            host=os.getenv("DB_HOST", "localhost"),
            port=int(os.getenv("DB_PORT", "3306")),
            user=os.getenv("DB_USER", "gym_app"),
            password=os.getenv("DB_PASSWORD", ""),
            database=os.getenv("DB_NAME", "gym_management_db"),
            autocommit=True,
        )
    return db_pool


def get_db():
    """Acquire a pooled MySQL connection for the current request."""
    if "db_conn" not in g:
        pool = init_db_pool()
        g.db_conn = pool.get_connection()
    return g.db_conn


@app.teardown_appcontext
def close_db(exception: BaseException | None = None) -> None:
    """Return the pooled connection back to the MySQL pool after each request."""
    conn = g.pop("db_conn", None)
    if conn is not None and conn.is_connected():
        conn.close()


# ---------------------------------------------------------------------------
# Security Helpers (Auth, CSRF, Validation)
# ---------------------------------------------------------------------------
def get_csrf_token() -> str:
    """Return or create a per-session CSRF token."""
    if "csrf_token" not in session:
        session["csrf_token"] = secrets.token_urlsafe(32)
    return session["csrf_token"]


def verify_csrf() -> None:
    """Validate CSRF token from X-CSRF-Token header or form input."""
    expected = session.get("csrf_token")
    provided = request.headers.get("X-CSRF-Token") or request.form.get("csrf_token")
    if not expected or not provided or not secrets.compare_digest(expected, provided):
        if request.path.startswith("/api/"):
            abort(403, description="Invalid or missing CSRF token.")
        abort(403)


@app.before_request
def enforce_csrf_and_session() -> None:
    """Protect all mutating endpoints (except Twilio webhook) with CSRF checks."""
    session.permanent = True
    if request.method in ("POST", "PUT", "PATCH", "DELETE"):
        # Public Twilio webhook and public self-check-in API use dedicated rules
        if request.path == "/whatsapp":
            return
        if request.path == "/api/checkin":
            verify_csrf()
            return
        verify_csrf()


def login_required(view_func):
    """Decorator requiring an authenticated admin session."""

    @wraps(view_func)
    def wrapped(*args, **kwargs):
        if "admin_id" not in session:
            if request.path.startswith("/api/"):
                return jsonify({"error": "Authentication required."}), 401
            return redirect(url_for("login", next=request.path))
        return view_func(*args, **kwargs)

    return wrapped


def get_gym_settings() -> dict[str, Any]:
    """Fetch white-label gym settings from DB with safe config fallback."""
    try:
        conn = get_db()
        cursor = conn.cursor(dictionary=True)
        cursor.execute(
            "SELECT gym_name, tagline, logo_url, logo_initials, currency_symbol "
            "FROM gym_settings ORDER BY id ASC LIMIT 1"
        )
        row = cursor.fetchone()
        cursor.close()
        if row:
            return row
    except MySQLError:
        pass
    return dict(DEFAULT_GYM_CONFIG)


@app.context_processor
def inject_template_globals() -> dict[str, Any]:
    """Inject gym settings, CSRF token, and active admin info into all templates."""
    return {
        "gym_settings": get_gym_settings(),
        "csrf_token": get_csrf_token(),
        "current_admin": {
            "id": session.get("admin_id"),
            "username": session.get("admin_username"),
            "full_name": session.get("admin_name"),
            "role": session.get("admin_role"),
        },
        "current_year": date.today().year,
    }


# ---------------------------------------------------------------------------
# Domain Calculations: BMI, Balanced Diet & 5-Meal Schedule
# ---------------------------------------------------------------------------
PHONE_REGEX = re.compile(r"^\+\d{8,15}$")


def normalize_phone(raw_phone: str) -> str:
    """Strip spaces/dashes and preserve leading '+' country code."""
    cleaned = re.sub(r"[\s\-()]", "", (raw_phone or "").strip())
    if cleaned.startswith("whatsapp:"):
        cleaned = cleaned.replace("whatsapp:", "", 1)
    return cleaned


def compute_bmi(weight_kg: float, height_cm: float) -> dict[str, Any]:
    """Calculate BMI value and standard clinical category."""
    height_m = max(height_cm / 100.0, 0.5)
    bmi = round(weight_kg / (height_m ** 2), 1)
    if bmi < 18.5:
        category = "Underweight"
    elif bmi < 25.0:
        category = "Normal"
    elif bmi < 30.0:
        category = "Overweight"
    else:
        category = "Obese"
    return {"bmi": bmi, "category": category}


def build_diet_plan(
    weight_kg: float,
    height_cm: float,
    age: int,
    gender: str,
    goal: str,
) -> dict[str, Any]:
    """
    Calculate daily calories, protein, carbs, and fat from member metrics and goal,
    then generate a balanced 5-meal schedule.
    Uses Mifflin-St Jeor BMR * 1.45 moderate training activity factor.
    """
    s = 5 if gender == "Male" else (-161 if gender == "Female" else -78)
    bmr = (10 * weight_kg) + (6.25 * height_cm) - (5 * age) + s
    tdee = bmr * 1.45

    if goal == "lose weight":
        calories = max(int(round(tdee - 450)), 1350)
        protein_g = int(round(weight_kg * 2.0))
        fat_g = int(round((calories * 0.25) / 9))
        goal_note = "Calorie deficit (-450 kcal) with high protein to preserve lean muscle."
    elif goal == "gain muscle":
        calories = int(round(tdee + 350))
        protein_g = int(round(weight_kg * 2.1))
        fat_g = int(round((calories * 0.25) / 9))
        goal_note = "Controlled surplus (+350 kcal) to support hypertrophy and recovery."
    else:  # stay fit
        calories = int(round(tdee))
        protein_g = int(round(weight_kg * 1.6))
        fat_g = int(round((calories * 0.28) / 9))
        goal_note = "Maintenance calories with balanced macros for sustained energy."

    remaining_cals = max(calories - (protein_g * 4 + fat_g * 9), 200)
    carbs_g = int(round(remaining_cals / 4))

    if goal == "lose weight":
        meals = [
            {
                "slot": "Meal 1 · Breakfast (08:00 AM)",
                "title": "Egg White & Oats Power Bowl",
                "items": "4 egg whites + 1 whole egg, 45g rolled oats with chia seeds, green tea",
                "calories": round(calories * 0.22),
            },
            {
                "slot": "Meal 2 · Mid-Morning (11:00 AM)",
                "title": "Greek Yogurt & Berries",
                "items": "150g low-fat yogurt, 10 almonds, half an apple",
                "calories": round(calories * 0.12),
            },
            {
                "slot": "Meal 3 · Lunch (02:00 PM)",
                "title": "Grilled Chicken & Quinoa Salad",
                "items": "160g grilled chicken breast, 100g brown rice or quinoa, cucumber & spinach",
                "calories": round(calories * 0.30),
            },
            {
                "slot": "Meal 4 · Pre/Post-Workout (05:30 PM)",
                "title": "Whey Shake & Banana",
                "items": "1 scoop whey protein in water + 1 medium banana",
                "calories": round(calories * 0.14),
            },
            {
                "slot": "Meal 5 · Dinner (08:30 PM)",
                "title": "Baked Fish & Steamed Vegetables",
                "items": "160g grilled fish or lean beef, steamed broccoli, zucchini, olive oil drizzle",
                "calories": round(calories * 0.22),
            },
        ]
    elif goal == "gain muscle":
        meals = [
            {
                "slot": "Meal 1 · Breakfast (08:00 AM)",
                "title": "Whole Eggs, Oats & Peanut Butter",
                "items": "3 whole eggs + 2 egg whites, 80g oats with 1 tbsp peanut butter & banana",
                "calories": round(calories * 0.23),
            },
            {
                "slot": "Meal 2 · Mid-Morning (11:00 AM)",
                "title": "Cottage Cheese & Mixed Nuts",
                "items": "150g paneer/cottage cheese, 25g walnuts & almonds, 1 whole wheat toast",
                "calories": round(calories * 0.15),
            },
            {
                "slot": "Meal 3 · Lunch (02:00 PM)",
                "title": "Chicken Breast, Basmati Rice & Greens",
                "items": "200g chicken breast, 220g cooked rice, mixed vegetable stir-fry",
                "calories": round(calories * 0.28),
            },
            {
                "slot": "Meal 4 · Post-Workout (06:00 PM)",
                "title": "Mass Recovery Shake",
                "items": "1.5 scoops whey protein, 300ml milk, 1 banana, 3 dates",
                "calories": round(calories * 0.14),
            },
            {
                "slot": "Meal 5 · Dinner (09:00 PM)",
                "title": "Lean Beef / Salmon & Sweet Potato",
                "items": "180g lean steak or salmon, 200g roasted sweet potato, sautéed greens",
                "calories": round(calories * 0.20),
            },
        ]
    else:
        meals = [
            {
                "slot": "Meal 1 · Breakfast (08:00 AM)",
                "title": "Omelette & Whole-Grain Toast",
                "items": "2 whole eggs + 2 egg whites, 2 multigrain toasts, seasonal fruit",
                "calories": round(calories * 0.22),
            },
            {
                "slot": "Meal 2 · Mid-Morning (11:00 AM)",
                "title": "Fruit & Roasted Chickpeas",
                "items": "1 apple or pear, 30g roasted chickpeas or mixed nuts",
                "calories": round(calories * 0.12),
            },
            {
                "slot": "Meal 3 · Lunch (02:00 PM)",
                "title": "Grilled Protein Plate",
                "items": "150g grilled chicken or lentils, 150g rice or 2 whole-wheat rotis, fresh salad",
                "calories": round(calories * 0.30),
            },
            {
                "slot": "Meal 4 · Evening Snack (05:30 PM)",
                "title": "Yogurt Smoothie or Boiled Eggs",
                "items": "2 boiled eggs or 200ml yogurt smoothie with berries",
                "calories": round(calories * 0.14),
            },
            {
                "slot": "Meal 5 · Dinner (08:30 PM)",
                "title": "Herb Chicken & Roasted Veggies",
                "items": "150g chicken or fish fillet, roasted bell peppers, carrots, light soup",
                "calories": round(calories * 0.22),
            },
        ]

    return {
        "calories": calories,
        "protein_g": protein_g,
        "carbs_g": carbs_g,
        "fat_g": fat_g,
        "goal_note": goal_note,
        "meals": meals,
    }


def serialize_row(row: dict[str, Any] | None) -> dict[str, Any] | None:
    """Convert MySQL Decimal/date/datetime/timedelta values to JSON-safe primitives."""
    if row is None:
        return None
    out: dict[str, Any] = {}
    for key, val in row.items():
        if hasattr(val, "isoformat"):
            out[key] = val.isoformat()
        elif isinstance(val, timedelta):
            total_sec = int(val.total_seconds())
            hrs, rem = divmod(total_sec, 3600)
            mins, secs = divmod(rem, 60)
            out[key] = f"{hrs:02d}:{mins:02d}:{secs:02d}"
        elif val.__class__.__name__ == "Decimal":
            out[key] = float(val)
        else:
            out[key] = val
    return out


# ---------------------------------------------------------------------------
# Twilio WhatsApp Sender Helper
# ---------------------------------------------------------------------------
def send_whatsapp_message(to_phone: str, body: str) -> tuple[str, str | None, str | None]:
    """
    Send a WhatsApp message using Twilio API credentials from env.
    Falls back to printing the message in console if credentials are missing.
    Returns (delivery_status, twilio_sid, error_message).
    """
    sid = os.getenv("TWILIO_ACCOUNT_SID", "").strip()
    token = os.getenv("TWILIO_AUTH_TOKEN", "").strip()
    from_num = os.getenv("TWILIO_WHATSAPP_FROM", "whatsapp:+14155238886").strip()

    formatted_to = to_phone if to_phone.startswith("whatsapp:") else f"whatsapp:{to_phone}"
    formatted_from = from_num if from_num.startswith("whatsapp:") else f"whatsapp:{from_num}"

    if not sid or not token or TwilioClient is None:
        print(f"[WHATSAPP CONSOLE FALLBACK] To: {formatted_to} | Message: {body}")
        return ("Console Logged", None, None)

    try:
        client = TwilioClient(sid, token)
        msg = client.messages.create(body=body, from_=formatted_from, to=formatted_to)
        return ("Sent", msg.sid, None)
    except Exception as exc:  # pragma: no cover - external Twilio error
        print(f"[WHATSAPP ERROR] To: {formatted_to} | Error: {exc}")
        return ("Failed", None, str(exc))


# ---------------------------------------------------------------------------
# Auth & Public Pages
# ---------------------------------------------------------------------------
@app.route("/login", methods=["GET", "POST"])
def login():
    """Admin authentication page and handler."""
    if request.method == "GET":
        if "admin_id" in session:
            return redirect(url_for("dashboard_page"))
        return render_template("login.html")

    username = (request.form.get("username") or "").strip()
    password = request.form.get("password") or ""

    if not username or not password:
        return render_template("login.html", error="Username and password are required."), 400

    try:
        conn = get_db()
        cursor = conn.cursor(dictionary=True)
        cursor.execute(
            "SELECT id, username, full_name, password_hash, role FROM admins WHERE username = %s",
            (username,),
        )
        admin = cursor.fetchone()
        cursor.close()
    except MySQLError as exc:
        return render_template("login.html", error=f"Database connection error: {exc}"), 500

    if not admin or not check_password_hash(admin["password_hash"], password):
        return render_template("login.html", error="Invalid username or password."), 401

    session.clear()
    session["admin_id"] = admin["id"]
    session["admin_username"] = admin["username"]
    session["admin_name"] = admin["full_name"]
    session["admin_role"] = admin["role"]
    session["csrf_token"] = secrets.token_urlsafe(32)

    next_url = request.args.get("next") or url_for("dashboard_page")
    if not next_url.startswith("/"):
        next_url = url_for("dashboard_page")
    return redirect(next_url)


@app.route("/logout", methods=["POST"])
def logout():
    """Terminate admin session."""
    session.clear()
    return redirect(url_for("login"))


@app.route("/checkin", methods=["GET"])
def checkin_page():
    """Optional public member self-check-in kiosk page."""
    return render_template("checkin.html")


@app.route("/api/checkin", methods=["POST"])
def api_self_checkin():
    """Allow an active member to check in once per day using their phone number."""
    payload = request.get_json(silent=True) or {}
    phone = normalize_phone(payload.get("phone", ""))
    if not PHONE_REGEX.match(phone):
        return jsonify({"error": "Enter a valid phone number with country code (e.g. +923011234501)."}), 400

    conn = get_db()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            "SELECT id, name, fee_status, status FROM members WHERE phone = %s",
            (phone,),
        )
        member = cursor.fetchone()
        if not member:
            return jsonify({"error": "No member found with that phone number."}), 404
        if member["status"] != "Active":
            return jsonify({"error": "Membership is marked as Left. Please contact front desk."}), 403

        cursor.execute(
            "SELECT id FROM attendance WHERE member_id = %s AND attendance_date = CURDATE()",
            (member["id"],),
        )
        if cursor.fetchone():
            return jsonify(
                {
                    "message": f"Welcome back, {member['name']}! You already checked in today.",
                    "already_checked_in": True,
                    "member_name": member["name"],
                    "fee_status": member["fee_status"],
                }
            )

        cursor.execute(
            "INSERT INTO attendance (member_id, attendance_date, check_in_time, source) "
            "VALUES (%s, CURDATE(), CURTIME(), 'Self')",
            (member["id"],),
        )
        return jsonify(
            {
                "message": f"Check-in recorded for {member['name']}. Have a great workout!",
                "already_checked_in": False,
                "member_name": member["name"],
                "fee_status": member["fee_status"],
            }
        ), 201
    finally:
        cursor.close()


# ---------------------------------------------------------------------------
# Protected Admin Pages
# ---------------------------------------------------------------------------
@app.route("/")
@login_required
def index():
    return redirect(url_for("dashboard_page"))


@app.route("/dashboard")
@login_required
def dashboard_page():
    return render_template("dashboard.html", active_page="dashboard")


@app.route("/members")
@login_required
def members_page():
    return render_template("members.html", active_page="members")


@app.route("/members/<int:member_id>")
@login_required
def member_detail_page(member_id: int):
    return render_template("member_detail.html", active_page="members", member_id=member_id)


@app.route("/trainers")
@login_required
def trainers_page():
    return render_template("trainers.html", active_page="trainers")


@app.route("/attendance")
@login_required
def attendance_page():
    return render_template("attendance.html", active_page="attendance")


@app.route("/payments")
@login_required
def payments_page():
    return render_template("payments.html", active_page="payments")


@app.route("/settings")
@login_required
def settings_page():
    return render_template("settings.html", active_page="settings")


# ---------------------------------------------------------------------------
# Dashboard Analytics JSON API
# ---------------------------------------------------------------------------
@app.route("/api/dashboard", methods=["GET"])
@login_required
def api_dashboard():
    """Return KPIs, monthly revenue chart data, top 5 defaulters, and broadcast logs."""
    conn = get_db()
    cursor = conn.cursor(dictionary=True)
    try:
        # Revenue totals (today, current month, current year)
        cursor.execute(
            """
            SELECT
                COALESCE(SUM(CASE WHEN payment_date = CURDATE() AND status IN ('Paid', 'Verified') THEN amount ELSE 0 END), 0) AS today_revenue,
                COALESCE(SUM(CASE WHEN MONTH(payment_date) = MONTH(CURDATE()) AND YEAR(payment_date) = YEAR(CURDATE()) AND status IN ('Paid', 'Verified') THEN amount ELSE 0 END), 0) AS monthly_revenue,
                COALESCE(SUM(CASE WHEN YEAR(payment_date) = YEAR(CURDATE()) AND status IN ('Paid', 'Verified') THEN amount ELSE 0 END), 0) AS yearly_revenue
            FROM payments
            """
        )
        rev = serialize_row(cursor.fetchone()) or {}

        # Member & attendance summary metrics
        cursor.execute(
            """
            SELECT
                COUNT(*) AS total_members,
                SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END) AS active_members,
                SUM(CASE WHEN status = 'Active' AND fee_status = 'Pending' THEN 1 ELSE 0 END) AS pending_fee_count
            FROM members
            """
        )
        counts = serialize_row(cursor.fetchone()) or {}

        cursor.execute(
            "SELECT COUNT(*) AS present_today FROM attendance WHERE attendance_date = CURDATE()"
        )
        att_today = cursor.fetchone() or {"present_today": 0}

        # Monthly revenue bar chart for current year (1..12)
        cursor.execute(
            """
            SELECT
                MONTH(payment_date) AS m,
                SUM(CASE WHEN status IN ('Paid', 'Verified') THEN amount ELSE 0 END) AS total_amount,
                SUM(CASE WHEN status = 'Verified' THEN amount ELSE 0 END) AS verified_amount
            FROM payments
            WHERE YEAR(payment_date) = YEAR(CURDATE())
            GROUP BY MONTH(payment_date)
            ORDER BY m ASC
            """
        )
        month_rows = {row["m"]: row for row in cursor.fetchall()}
        month_names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
        monthly_chart = []
        for idx in range(1, 13):
            r = month_rows.get(idx)
            monthly_chart.append(
                {
                    "month": month_names[idx - 1],
                    "total_revenue": float(r["total_amount"]) if r else 0.0,
                    "verified_revenue": float(r["verified_amount"]) if r else 0.0,
                }
            )

        # Top 5 defaulters (oldest unpaid due_date) using pending_fees view
        cursor.execute(
            """
            SELECT member_id, name, phone, trainer_name, gym_fee, trainer_fee, total_due, due_date, days_overdue
            FROM pending_fees
            ORDER BY due_date ASC
            LIMIT 5
            """
        )
        top_defaulters = [serialize_row(r) for r in cursor.fetchall()]

        # Subquery: Active members who have never attended this month
        cursor.execute(
            """
            SELECT COUNT(*) AS inactive_this_month
            FROM members
            WHERE status = 'Active'
              AND id NOT IN (
                  SELECT DISTINCT member_id
                  FROM attendance
                  WHERE MONTH(attendance_date) = MONTH(CURDATE())
                    AND YEAR(attendance_date) = YEAR(CURDATE())
              )
            """
        )
        inactive_row = cursor.fetchone() or {"inactive_this_month": 0}

        return jsonify(
            {
                "kpis": {
                    "today_revenue": rev.get("today_revenue", 0),
                    "monthly_revenue": rev.get("monthly_revenue", 0),
                    "yearly_revenue": rev.get("yearly_revenue", 0),
                    "total_members": int(counts.get("total_members") or 0),
                    "active_members": int(counts.get("active_members") or 0),
                    "pending_fee_count": int(counts.get("pending_fee_count") or 0),
                    "present_today": int(att_today.get("present_today") or 0),
                    "inactive_this_month": int(inactive_row.get("inactive_this_month") or 0),
                },
                "monthly_chart": monthly_chart,
                "top_defaulters": top_defaulters,
            }
        )
    finally:
        cursor.close()


# ---------------------------------------------------------------------------
# Members CRUD, Fee Status Toggle, Weight Logs & Diet APIs
# ---------------------------------------------------------------------------
def validate_member_payload(data: dict[str, Any]) -> tuple[dict[str, Any] | None, str | None]:
    """Validate and sanitize member creation/update payloads."""
    name = (data.get("name") or "").strip()
    phone = normalize_phone(data.get("phone", ""))
    gender = data.get("gender", "Male")
    goal = data.get("goal", "stay fit")
    join_date_str = (data.get("join_date") or date.today().isoformat()).strip()

    if len(name) < 2 or len(name) > 100:
        return None, "Member name must be between 2 and 100 characters."
    if not PHONE_REGEX.match(phone):
        return None, "Phone must include country code (e.g. +923001234567)."
    if gender not in ("Male", "Female", "Other"):
        return None, "Invalid gender option."
    if goal not in ("lose weight", "gain muscle", "stay fit"):
        return None, "Goal must be lose weight, gain muscle, or stay fit."

    try:
        age = int(data.get("age", 0))
        height_cm = float(data.get("height_cm", 0))
        weight_kg = float(data.get("weight_kg", data.get("current_weight", 0)))
        monthly_fee = float(data.get("monthly_fee", 0))
        datetime.strptime(join_date_str, "%Y-%m-%d")
    except (TypeError, ValueError):
        return None, "Age, height, weight, monthly fee, and join date must be valid values."

    if not (1 <= age <= 120):
        return None, "Age must be between 1 and 120."
    if height_cm <= 0 or height_cm > 260:
        return None, "Height must be positive (in cm)."
    if weight_kg <= 0 or weight_kg > 400:
        return None, "Weight must be positive (in kg)."
    if monthly_fee < 0:
        return None, "Monthly fee cannot be negative."

    needs_trainer = bool(data.get("needs_trainer"))
    trainer_id = data.get("trainer_id")
    if needs_trainer:
        try:
            trainer_id = int(trainer_id)
        except (TypeError, ValueError):
            return None, "Please select a trainer when 'Needs trainer' is enabled."
    else:
        trainer_id = None

    return (
        {
            "name": name,
            "phone": phone,
            "age": age,
            "gender": gender,
            "height_cm": round(height_cm, 2),
            "weight_kg": round(weight_kg, 2),
            "goal": goal,
            "join_date": join_date_str,
            "monthly_fee": round(monthly_fee, 2),
            "needs_trainer": 1 if needs_trainer else 0,
            "trainer_id": trainer_id,
        },
        None,
    )


@app.route("/api/members", methods=["GET"])
@login_required
def api_list_members():
    """Search, filter, and paginate members with trainer info and monthly attendance count."""
    search_q = (request.args.get("q") or "").strip()
    fee_status = (request.args.get("fee_status") or "All").strip()
    member_status = (request.args.get("status") or "Active").strip()
    page = max(int(request.args.get("page", 1) or 1), 1)
    per_page = min(max(int(request.args.get("per_page", 10) or 10), 5), 20)
    offset = (page - 1) * per_page

    where_clauses = []
    params: list[Any] = []

    if member_status in ("Active", "Left"):
        where_clauses.append("m.status = %s")
        params.append(member_status)

    if fee_status in ("Pending", "Paid", "Verified"):
        where_clauses.append("m.fee_status = %s")
        params.append(fee_status)

    if search_q:
        where_clauses.append("(m.name LIKE %s OR m.phone LIKE %s)")
        like_term = f"%{search_q}%"
        params.extend([like_term, like_term])

    where_sql = f"WHERE {' AND '.join(where_clauses)}" if where_clauses else ""

    conn = get_db()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(f"SELECT COUNT(*) AS total FROM members m {where_sql}", tuple(params))
        total = int((cursor.fetchone() or {}).get("total") or 0)

        query = f"""
            SELECT
                m.id, m.name, m.phone, m.age, m.gender, m.height_cm,
                m.starting_weight, m.current_weight, m.goal, m.join_date, m.due_date,
                m.monthly_fee, m.needs_trainer, m.trainer_id, m.trainer_fee,
                (m.monthly_fee + m.trainer_fee) AS total_fee,
                m.fee_status, m.status,
                t.name AS trainer_name, t.speciality AS trainer_speciality,
                COALESCE(att.monthly_visits, 0) AS monthly_attendance
            FROM members m
            LEFT JOIN trainers t ON m.trainer_id = t.id
            LEFT JOIN (
                SELECT member_id, COUNT(*) AS monthly_visits
                FROM attendance
                WHERE MONTH(attendance_date) = MONTH(CURDATE())
                  AND YEAR(attendance_date) = YEAR(CURDATE())
                GROUP BY member_id
            ) att ON m.id = att.member_id
            {where_sql}
            ORDER BY m.id DESC
            LIMIT %s OFFSET %s
        """
        cursor.execute(query, tuple(params + [per_page, offset]))
        rows = [serialize_row(r) for r in cursor.fetchall()]

        total_pages = max((total + per_page - 1) // per_page, 1)
        return jsonify(
            {
                "members": rows,
                "pagination": {
                    "page": page,
                    "per_page": per_page,
                    "total": total,
                    "total_pages": total_pages,
                },
            }
        )
    finally:
        cursor.close()


@app.route("/api/members", methods=["POST"])
@login_required
def api_create_member():
    """Add a new member + initial weight log inside a MySQL transaction."""
    payload = request.get_json(silent=True) or {}
    clean, err = validate_member_payload(payload)
    if err or clean is None:
        return jsonify({"error": err}), 400

    conn = get_db()
    cursor = conn.cursor(dictionary=True)
    try:
        conn.start_transaction()

        trainer_fee = 0.0
        if clean["needs_trainer"] and clean["trainer_id"]:
            cursor.execute(
                """
                SELECT t.id, t.monthly_fee, t.capacity,
                       (SELECT COUNT(*) FROM members m WHERE m.trainer_id = t.id AND m.status = 'Active') AS assigned_count
                FROM trainers t
                WHERE t.id = %s AND t.is_active = 1
                """,
                (clean["trainer_id"],),
            )
            trainer = cursor.fetchone()
            if not trainer:
                conn.rollback()
                return jsonify({"error": "Selected trainer does not exist or is inactive."}), 400
            if int(trainer["assigned_count"]) >= int(trainer["capacity"]):
                conn.rollback()
                return jsonify({"error": "Selected trainer has reached maximum member capacity."}), 409
            trainer_fee = float(trainer["monthly_fee"])

        join_dt = datetime.strptime(clean["join_date"], "%Y-%m-%d").date()
        due_dt = (join_dt + timedelta(days=30)).isoformat()

        cursor.execute(
            """
            INSERT INTO members (
                name, phone, age, gender, height_cm, starting_weight, current_weight,
                goal, join_date, due_date, monthly_fee, needs_trainer, trainer_id,
                trainer_fee, fee_status, status
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'Pending', 'Active')
            """,
            (
                clean["name"],
                clean["phone"],
                clean["age"],
                clean["gender"],
                clean["height_cm"],
                clean["weight_kg"],
                clean["weight_kg"],
                clean["goal"],
                clean["join_date"],
                due_dt,
                clean["monthly_fee"],
                clean["needs_trainer"],
                clean["trainer_id"],
                trainer_fee,
            ),
        )
        new_id = cursor.lastrowid

        cursor.execute(
            "INSERT INTO weight_logs (member_id, weight_kg, logged_date, notes) VALUES (%s, %s, %s, %s)",
            (new_id, clean["weight_kg"], clean["join_date"], "Initial starting weight"),
        )

        conn.commit()
        return jsonify({"message": "Member added successfully.", "id": new_id}), 201
    except MySQLError as exc:
        conn.rollback()
        if exc.errno == 1062:
            return jsonify({"error": "A member with this phone number already exists."}), 409
        return jsonify({"error": f"Database error: {exc.msg}"}), 500
    finally:
        cursor.close()


@app.route("/api/members/<int:member_id>", methods=["GET"])
@login_required
def api_get_member_detail(member_id: int):
    """Fetch complete member profile, BMI, weight history, 5-meal diet plan, attendance, and payments."""
    conn = get_db()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT m.*, (m.monthly_fee + m.trainer_fee) AS total_fee,
                   t.name AS trainer_name, t.speciality AS trainer_speciality, t.phone AS trainer_phone
            FROM members m
            LEFT JOIN trainers t ON m.trainer_id = t.id
            WHERE m.id = %s
            """,
            (member_id,),
        )
        member = serialize_row(cursor.fetchone())
        if not member:
            return jsonify({"error": "Member not found."}), 404

        cursor.execute(
            """
            SELECT id, weight_kg, logged_date, notes
            FROM weight_logs
            WHERE member_id = %s
            ORDER BY logged_date ASC, id ASC
            """,
            (member_id,),
        )
        weight_logs = [serialize_row(r) for r in cursor.fetchall()]

        cursor.execute(
            """
            SELECT id, payment_date, amount, method, status, notes
            FROM payments
            WHERE member_id = %s
            ORDER BY payment_date DESC, id DESC
            LIMIT 25
            """,
            (member_id,),
        )
        payments = [serialize_row(r) for r in cursor.fetchall()]

        cursor.execute(
            """
            SELECT COUNT(*) AS monthly_attendance
            FROM attendance
            WHERE member_id = %s
              AND MONTH(attendance_date) = MONTH(CURDATE())
              AND YEAR(attendance_date) = YEAR(CURDATE())
            """,
            (member_id,),
        )
        att_count = int((cursor.fetchone() or {}).get("monthly_attendance") or 0)

        bmi_info = compute_bmi(float(member["current_weight"]), float(member["height_cm"]))
        diet_plan = build_diet_plan(
            float(member["current_weight"]),
            float(member["height_cm"]),
            int(member["age"]),
            str(member["gender"]),
            str(member["goal"]),
        )

        return jsonify(
            {
                "member": member,
                "bmi": bmi_info,
                "diet_plan": diet_plan,
                "weight_logs": weight_logs,
                "payments": payments,
                "monthly_attendance": att_count,
            }
        )
    finally:
        cursor.close()


@app.route("/api/members/<int:member_id>", methods=["PUT"])
@login_required
def api_update_member(member_id: int):
    """Update member profile and trainer assignment inside a transaction."""
    payload = request.get_json(silent=True) or {}
    clean, err = validate_member_payload(payload)
    if err or clean is None:
        return jsonify({"error": err}), 400

    status_val = payload.get("status", "Active")
    if status_val not in ("Active", "Left"):
        status_val = "Active"

    conn = get_db()
    cursor = conn.cursor(dictionary=True)
    try:
        conn.start_transaction()

        cursor.execute("SELECT id FROM members WHERE id = %s", (member_id,))
        if not cursor.fetchone():
            conn.rollback()
            return jsonify({"error": "Member not found."}), 404

        trainer_fee = 0.0
        if clean["needs_trainer"] and clean["trainer_id"]:
            cursor.execute(
                """
                SELECT t.id, t.monthly_fee, t.capacity,
                       (SELECT COUNT(*) FROM members m WHERE m.trainer_id = t.id AND m.status = 'Active' AND m.id <> %s) AS assigned_count
                FROM trainers t
                WHERE t.id = %s AND t.is_active = 1
                """,
                (member_id, clean["trainer_id"]),
            )
            trainer = cursor.fetchone()
            if not trainer:
                conn.rollback()
                return jsonify({"error": "Selected trainer does not exist or is inactive."}), 400
            if int(trainer["assigned_count"]) >= int(trainer["capacity"]):
                conn.rollback()
                return jsonify({"error": "Selected trainer is at full capacity."}), 409
            trainer_fee = float(trainer["monthly_fee"])

        cursor.execute(
            """
            UPDATE members
            SET name = %s, phone = %s, age = %s, gender = %s, height_cm = %s,
                current_weight = %s, goal = %s, join_date = %s, monthly_fee = %s,
                needs_trainer = %s, trainer_id = %s, trainer_fee = %s, status = %s
            WHERE id = %s
            """,
            (
                clean["name"],
                clean["phone"],
                clean["age"],
                clean["gender"],
                clean["height_cm"],
                clean["weight_kg"],
                clean["goal"],
                clean["join_date"],
                clean["monthly_fee"],
                clean["needs_trainer"],
                clean["trainer_id"],
                trainer_fee,
                status_val,
                member_id,
            ),
        )
        conn.commit()
        return jsonify({"message": "Member updated successfully."})
    except MySQLError as exc:
        conn.rollback()
        if exc.errno == 1062:
            return jsonify({"error": "Phone number belongs to another member."}), 409
        return jsonify({"error": f"Database error: {exc.msg}"}), 500
    finally:
        cursor.close()


@app.route("/api/members/<int:member_id>", methods=["DELETE"])
@login_required
def api_delete_member(member_id: int):
    """
    Delete a member inside a transaction.
    ON DELETE CASCADE automatically removes attendance, payments, weight_logs, and message_logs.
    """
    conn = get_db()
    cursor = conn.cursor(dictionary=True)
    try:
        conn.start_transaction()
        cursor.execute("SELECT id, name FROM members WHERE id = %s", (member_id,))
        member = cursor.fetchone()
        if not member:
            conn.rollback()
            return jsonify({"error": "Member not found."}), 404

        cursor.execute("DELETE FROM members WHERE id = %s", (member_id,))
        conn.commit()
        return jsonify({"message": f"Member '{member['name']}' and related records deleted."})
    except MySQLError as exc:
        conn.rollback()
        return jsonify({"error": f"Failed to delete member: {exc.msg}"}), 500
    finally:
        cursor.close()


@app.route("/api/members/<int:member_id>/fee-status", methods=["POST"])
@login_required
def api_change_fee_status(member_id: int):
    """
    One-click fee status toggle / payment recorder using an explicit MySQL transaction:
    - Pending -> Paid: inserts payment record, updates fee_status, extends due_date by 1 month.
    - Paid -> Verified: updates latest Paid payment to Verified & sets member fee_status='Verified'.
    - Verified -> Pending: resets member fee_status='Pending' for new cycle.
    """
    payload = request.get_json(silent=True) or {}
    target_status = payload.get("fee_status")
    method = payload.get("method", "Cash")
    if method not in ("Cash", "Bank Transfer", "Easypaisa", "JazzCash", "Card"):
        method = "Cash"

    conn = get_db()
    cursor = conn.cursor(dictionary=True)
    try:
        conn.start_transaction()
        cursor.execute(
            "SELECT id, fee_status, monthly_fee, trainer_fee, due_date FROM members WHERE id = %s FOR UPDATE",
            (member_id,),
        )
        member = cursor.fetchone()
        if not member:
            conn.rollback()
            return jsonify({"error": "Member not found."}), 404

        current_status = member["fee_status"]
        if not target_status:
            cycle = {"Pending": "Paid", "Paid": "Verified", "Verified": "Pending"}
            target_status = cycle.get(current_status, "Paid")

        if target_status not in ("Pending", "Paid", "Verified"):
            conn.rollback()
            return jsonify({"error": "Invalid fee status."}), 400

        total_amount = float(member["monthly_fee"]) + float(member["trainer_fee"])

        if target_status == "Paid":
            amount = float(payload.get("amount") or total_amount)
            if amount < 0:
                conn.rollback()
                return jsonify({"error": "Amount cannot be negative."}), 400
            cursor.execute(
                "INSERT INTO payments (member_id, payment_date, amount, method, status, notes) "
                "VALUES (%s, CURDATE(), %s, %s, 'Paid', %s)",
                (member_id, amount, method, "One-click fee payment"),
            )
            cursor.execute(
                "UPDATE members SET fee_status = 'Paid', "
                "due_date = DATE_ADD(GREATEST(due_date, CURDATE()), INTERVAL 1 MONTH) WHERE id = %s",
                (member_id,),
            )
        elif target_status == "Verified":
            cursor.execute(
                "SELECT id FROM payments WHERE member_id = %s ORDER BY payment_date DESC, id DESC LIMIT 1",
                (member_id,),
            )
            latest_payment = cursor.fetchone()
            if latest_payment and current_status == "Paid":
                cursor.execute(
                    "UPDATE payments SET status = 'Verified' WHERE id = %s",
                    (latest_payment["id"],),
                )
            else:
                cursor.execute(
                    "INSERT INTO payments (member_id, payment_date, amount, method, status, notes) "
                    "VALUES (%s, CURDATE(), %s, %s, 'Verified', %s)",
                    (member_id, total_amount, method, "Admin verified payment"),
                )
                cursor.execute(
                    "UPDATE members SET due_date = DATE_ADD(GREATEST(due_date, CURDATE()), INTERVAL 1 MONTH) WHERE id = %s",
                    (member_id,),
                )
            cursor.execute("UPDATE members SET fee_status = 'Verified' WHERE id = %s", (member_id,))
        else:  # Pending
            cursor.execute("UPDATE members SET fee_status = 'Pending' WHERE id = %s", (member_id,))

        conn.commit()
        return jsonify({"message": f"Fee status updated to {target_status}.", "fee_status": target_status})
    except MySQLError as exc:
        conn.rollback()
        return jsonify({"error": f"Transaction failed: {exc.msg}"}), 500
    finally:
        cursor.close()


@app.route("/api/members/<int:member_id>/weights", methods=["POST"])
@login_required
def api_log_weight(member_id: int):
    """Log a new weight measurement and update member's current_weight inside a transaction."""
    payload = request.get_json(silent=True) or {}
    try:
        weight_kg = round(float(payload.get("weight_kg", 0)), 2)
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid weight value."}), 400

    if weight_kg <= 0 or weight_kg > 400:
        return jsonify({"error": "Weight must be between 1 and 400 kg."}), 400

    logged_date = (payload.get("logged_date") or date.today().isoformat()).strip()
    notes = (payload.get("notes") or "Progress weigh-in").strip()[:255]

    conn = get_db()
    cursor = conn.cursor(dictionary=True)
    try:
        conn.start_transaction()
        cursor.execute("SELECT id FROM members WHERE id = %s", (member_id,))
        if not cursor.fetchone():
            conn.rollback()
            return jsonify({"error": "Member not found."}), 404

        cursor.execute(
            "INSERT INTO weight_logs (member_id, weight_kg, logged_date, notes) VALUES (%s, %s, %s, %s)",
            (member_id, weight_kg, logged_date, notes),
        )
        cursor.execute(
            "UPDATE members SET current_weight = %s WHERE id = %s",
            (weight_kg, member_id),
        )
        conn.commit()
        return jsonify({"message": "Weight log saved."}), 201
    except MySQLError as exc:
        conn.rollback()
        return jsonify({"error": f"Database error: {exc.msg}"}), 500
    finally:
        cursor.close()


# ---------------------------------------------------------------------------
# Trainers API
# ---------------------------------------------------------------------------
@app.route("/api/trainers", methods=["GET"])
@login_required
def api_list_trainers():
    """List all trainers with assigned member counts and monthly trainer revenue."""
    conn = get_db()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT
                t.id, t.name, t.phone, t.speciality, t.monthly_fee, t.capacity, t.is_active,
                COUNT(m.id) AS assigned_members,
                COALESCE(SUM(m.trainer_fee), 0) AS monthly_revenue
            FROM trainers t
            LEFT JOIN members m ON t.id = m.trainer_id AND m.status = 'Active'
            GROUP BY t.id, t.name, t.phone, t.speciality, t.monthly_fee, t.capacity, t.is_active
            ORDER BY t.id ASC
            """
        )
        return jsonify({"trainers": [serialize_row(r) for r in cursor.fetchall()]})
    finally:
        cursor.close()


@app.route("/api/trainers", methods=["POST"])
@login_required
def api_create_trainer():
    """Add a new trainer."""
    payload = request.get_json(silent=True) or {}
    name = (payload.get("name") or "").strip()
    phone = normalize_phone(payload.get("phone", ""))
    speciality = (payload.get("speciality") or "").strip()

    try:
        monthly_fee = round(float(payload.get("monthly_fee", 0)), 2)
        capacity = int(payload.get("capacity", 10))
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid fee or capacity."}), 400

    if len(name) < 2 or len(speciality) < 2:
        return jsonify({"error": "Trainer name and speciality are required."}), 400
    if phone and not PHONE_REGEX.match(phone):
        return jsonify({"error": "Phone must include country code (e.g. +923001112233)."}), 400
    if monthly_fee < 0 or capacity < 1:
        return jsonify({"error": "Fee must be >= 0 and capacity >= 1."}), 400

    conn = get_db()
    cursor = conn.cursor()
    try:
        cursor.execute(
            "INSERT INTO trainers (name, phone, speciality, monthly_fee, capacity, is_active) "
            "VALUES (%s, %s, %s, %s, %s, 1)",
            (name, phone or None, speciality, monthly_fee, capacity),
        )
        return jsonify({"message": "Trainer added.", "id": cursor.lastrowid}), 201
    except MySQLError as exc:
        if exc.errno == 1062:
            return jsonify({"error": "Phone number already belongs to another trainer."}), 409
        return jsonify({"error": f"Database error: {exc.msg}"}), 500
    finally:
        cursor.close()


@app.route("/api/trainers/<int:trainer_id>", methods=["PUT"])
@login_required
def api_update_trainer(trainer_id: int):
    """Update trainer details."""
    payload = request.get_json(silent=True) or {}
    name = (payload.get("name") or "").strip()
    phone = normalize_phone(payload.get("phone", ""))
    speciality = (payload.get("speciality") or "").strip()
    try:
        monthly_fee = round(float(payload.get("monthly_fee", 0)), 2)
        capacity = int(payload.get("capacity", 10))
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid fee or capacity."}), 400

    conn = get_db()
    cursor = conn.cursor()
    try:
        cursor.execute(
            "UPDATE trainers SET name = %s, phone = %s, speciality = %s, monthly_fee = %s, capacity = %s "
            "WHERE id = %s",
            (name, phone or None, speciality, monthly_fee, capacity, trainer_id),
        )
        return jsonify({"message": "Trainer updated."})
    except MySQLError as exc:
        return jsonify({"error": f"Database error: {exc.msg}"}), 500
    finally:
        cursor.close()


@app.route("/api/trainers/<int:trainer_id>", methods=["DELETE"])
@login_required
def api_delete_trainer(trainer_id: int):
    """Delete a trainer (members.trainer_id becomes NULL via ON DELETE SET NULL)."""
    conn = get_db()
    cursor = conn.cursor()
    try:
        conn.start_transaction()
        cursor.execute("UPDATE members SET needs_trainer = 0, trainer_fee = 0 WHERE trainer_id = %s", (trainer_id,))
        cursor.execute("DELETE FROM trainers WHERE id = %s", (trainer_id,))
        conn.commit()
        return jsonify({"message": "Trainer removed. Assigned members converted to self-guided."})
    except MySQLError as exc:
        conn.rollback()
        return jsonify({"error": f"Database error: {exc.msg}"}), 500
    finally:
        cursor.close()


# ---------------------------------------------------------------------------
# Attendance API
# ---------------------------------------------------------------------------
@app.route("/api/attendance", methods=["GET"])
@login_required
def api_list_attendance():
    """Fetch active members with attendance status for a date and monthly count."""
    target_date = (request.args.get("date") or date.today().isoformat()).strip()
    search_q = (request.args.get("q") or "").strip()
    page = max(int(request.args.get("page", 1) or 1), 1)
    per_page = min(max(int(request.args.get("per_page", 15) or 15), 5), 25)
    offset = (page - 1) * per_page

    where_sql = "WHERE m.status = 'Active'"
    params: list[Any] = [target_date]
    count_params: list[Any] = []
    if search_q:
        where_sql += " AND (m.name LIKE %s OR m.phone LIKE %s)"
        like = f"%{search_q}%"
        params.extend([like, like])
        count_params.extend([like, like])

    conn = get_db()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            f"SELECT COUNT(*) AS total FROM members m {where_sql}",
            tuple(count_params),
        )
        total = int((cursor.fetchone() or {}).get("total") or 0)

        cursor.execute(
            f"""
            SELECT
                m.id, m.name, m.phone, m.fee_status,
                a.id AS attendance_id, a.check_in_time, a.source,
                COALESCE(mc.monthly_count, 0) AS monthly_count
            FROM members m
            LEFT JOIN attendance a
                ON m.id = a.member_id AND a.attendance_date = %s
            LEFT JOIN (
                SELECT member_id, COUNT(*) AS monthly_count
                FROM attendance
                WHERE MONTH(attendance_date) = MONTH(CURDATE())
                  AND YEAR(attendance_date) = YEAR(CURDATE())
                GROUP BY member_id
            ) mc ON m.id = mc.member_id
            {where_sql}
            ORDER BY (a.id IS NOT NULL) DESC, m.name ASC
            LIMIT %s OFFSET %s
            """,
            tuple(params + [per_page, offset]),
        )
        rows = [serialize_row(r) for r in cursor.fetchall()]
        return jsonify(
            {
                "date": target_date,
                "records": rows,
                "pagination": {
                    "page": page,
                    "per_page": per_page,
                    "total": total,
                    "total_pages": max((total + per_page - 1) // per_page, 1),
                },
            }
        )
    finally:
        cursor.close()


@app.route("/api/attendance", methods=["POST"])
@login_required
def api_mark_attendance():
    """Mark one attendance record per member per day."""
    payload = request.get_json(silent=True) or {}
    try:
        member_id = int(payload.get("member_id", 0))
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid member_id."}), 400

    att_date = (payload.get("date") or date.today().isoformat()).strip()

    conn = get_db()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            "SELECT id FROM attendance WHERE member_id = %s AND attendance_date = %s",
            (member_id, att_date),
        )
        if cursor.fetchone():
            return jsonify({"message": "Attendance already marked for this date.", "already_marked": True})

        cursor.execute(
            "INSERT INTO attendance (member_id, attendance_date, check_in_time, source) "
            "VALUES (%s, %s, CURTIME(), 'Admin')",
            (member_id, att_date),
        )
        return jsonify({"message": "Attendance marked.", "already_marked": False}), 201
    except MySQLError as exc:
        return jsonify({"error": f"Database error: {exc.msg}"}), 500
    finally:
        cursor.close()


# ---------------------------------------------------------------------------
# Payments Ledger API
# ---------------------------------------------------------------------------
@app.route("/api/payments", methods=["GET"])
@login_required
def api_list_payments():
    """Paginated payments history joined with member details."""
    search_q = (request.args.get("q") or "").strip()
    status_filter = (request.args.get("status") or "All").strip()
    page = max(int(request.args.get("page", 1) or 1), 1)
    per_page = min(max(int(request.args.get("per_page", 12) or 12), 5), 20)
    offset = (page - 1) * per_page

    where_clauses = []
    params: list[Any] = []
    if status_filter in ("Pending", "Paid", "Verified"):
        where_clauses.append("p.status = %s")
        params.append(status_filter)
    if search_q:
        where_clauses.append("(m.name LIKE %s OR m.phone LIKE %s)")
        like = f"%{search_q}%"
        params.extend([like, like])

    where_sql = f"WHERE {' AND '.join(where_clauses)}" if where_clauses else ""

    conn = get_db()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            f"SELECT COUNT(*) AS total FROM payments p INNER JOIN members m ON p.member_id = m.id {where_sql}",
            tuple(params),
        )
        total = int((cursor.fetchone() or {}).get("total") or 0)

        cursor.execute(
            f"""
            SELECT p.id, p.member_id, m.name AS member_name, m.phone,
                   p.payment_date, p.amount, p.method, p.status, p.notes
            FROM payments p
            INNER JOIN members m ON p.member_id = m.id
            {where_sql}
            ORDER BY p.payment_date DESC, p.id DESC
            LIMIT %s OFFSET %s
            """,
            tuple(params + [per_page, offset]),
        )
        rows = [serialize_row(r) for r in cursor.fetchall()]
        return jsonify(
            {
                "payments": rows,
                "pagination": {
                    "page": page,
                    "per_page": per_page,
                    "total": total,
                    "total_pages": max((total + per_page - 1) // per_page, 1),
                },
            }
        )
    finally:
        cursor.close()


@app.route("/api/payments", methods=["POST"])
@login_required
def api_record_payment():
    """Record a payment using a MySQL transaction (insert payment + update member + extend due_date)."""
    payload = request.get_json(silent=True) or {}
    try:
        member_id = int(payload.get("member_id", 0))
        amount = round(float(payload.get("amount", 0)), 2)
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid member or amount."}), 400

    method = payload.get("method", "Cash")
    status = payload.get("status", "Paid")
    notes = (payload.get("notes") or "Monthly fee payment").strip()[:255]
    payment_date = (payload.get("payment_date") or date.today().isoformat()).strip()

    if amount < 0:
        return jsonify({"error": "Amount cannot be negative."}), 400
    if method not in ("Cash", "Bank Transfer", "Easypaisa", "JazzCash", "Card"):
        method = "Cash"
    if status not in ("Paid", "Verified"):
        status = "Paid"

    conn = get_db()
    cursor = conn.cursor(dictionary=True)
    try:
        conn.start_transaction()
        cursor.execute("SELECT id FROM members WHERE id = %s FOR UPDATE", (member_id,))
        if not cursor.fetchone():
            conn.rollback()
            return jsonify({"error": "Member not found."}), 404

        cursor.execute(
            "INSERT INTO payments (member_id, payment_date, amount, method, status, notes) "
            "VALUES (%s, %s, %s, %s, %s, %s)",
            (member_id, payment_date, amount, method, status, notes),
        )
        cursor.execute(
            "UPDATE members SET fee_status = %s, "
            "due_date = DATE_ADD(GREATEST(due_date, CURDATE()), INTERVAL 1 MONTH) WHERE id = %s",
            (status, member_id),
        )
        conn.commit()
        return jsonify({"message": "Payment recorded successfully."}), 201
    except MySQLError as exc:
        conn.rollback()
        return jsonify({"error": f"Transaction failed: {exc.msg}"}), 500
    finally:
        cursor.close()


@app.route("/api/payments/<int:payment_id>/verify", methods=["PATCH"])
@login_required
def api_verify_payment(payment_id: int):
    """Verify a payment and sync member fee_status inside a transaction."""
    conn = get_db()
    cursor = conn.cursor(dictionary=True)
    try:
        conn.start_transaction()
        cursor.execute("SELECT id, member_id FROM payments WHERE id = %s", (payment_id,))
        p = cursor.fetchone()
        if not p:
            conn.rollback()
            return jsonify({"error": "Payment record not found."}), 404

        cursor.execute("UPDATE payments SET status = 'Verified' WHERE id = %s", (payment_id,))
        cursor.execute("UPDATE members SET fee_status = 'Verified' WHERE id = %s", (p["member_id"],))
        conn.commit()
        return jsonify({"message": "Payment verified."})
    except MySQLError as exc:
        conn.rollback()
        return jsonify({"error": f"Database error: {exc.msg}"}), 500
    finally:
        cursor.close()


# ---------------------------------------------------------------------------
# WhatsApp Broadcast & Twilio Webhook
# ---------------------------------------------------------------------------
@app.route("/api/whatsapp/broadcast", methods=["POST"])
@login_required
def api_whatsapp_broadcast():
    """
    ONE-BUTTON personalized WhatsApp broadcast to all active registered members.
    Sends fee status + total amount due, asking YES to continue or NO to leave.
    """
    settings = get_gym_settings()
    currency = settings.get("currency_symbol", "Rs")
    gym_name = settings.get("gym_name", "IronPulse Fitness")

    conn = get_db()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT id, name, phone, fee_status, (monthly_fee + trainer_fee) AS total_fee
            FROM members
            WHERE status = 'Active'
            ORDER BY id ASC
            """
        )
        members = cursor.fetchall()

        sent_count = 0
        console_count = 0
        failed_count = 0
        results = []

        for m in members:
            total_fee_int = int(round(float(m["total_fee"])))
            if m["fee_status"] == "Pending":
                body = (
                    f"Hi {m['name']}, your {gym_name} fee of {currency} {total_fee_int} is pending. "
                    f"Please deposit it. Reply YES to continue your gym or NO to leave."
                )
            elif m["fee_status"] == "Paid":
                body = (
                    f"Hi {m['name']}, we received your {gym_name} fee of {currency} {total_fee_int} "
                    f"(pending admin verification). Reply YES to continue your gym or NO to leave."
                )
            else:
                body = (
                    f"Hi {m['name']}, your {gym_name} fee of {currency} {total_fee_int} is verified. "
                    f"Reply YES to stay active or NO if you wish to leave."
                )

            delivery_status, tw_sid, err = send_whatsapp_message(m["phone"], body)
            if delivery_status == "Sent":
                sent_count += 1
            elif delivery_status == "Console Logged":
                console_count += 1
            else:
                failed_count += 1

            cursor.execute(
                "INSERT INTO message_logs (member_id, phone, direction, message_body, delivery_status, twilio_sid) "
                "VALUES (%s, %s, 'Outbound', %s, %s, %s)",
                (m["id"], m["phone"], body, delivery_status, tw_sid),
            )
            results.append(
                {
                    "member_id": m["id"],
                    "name": m["name"],
                    "phone": m["phone"],
                    "status": delivery_status,
                    "error": err,
                }
            )

        return jsonify(
            {
                "total": len(members),
                "sent": sent_count,
                "console_logged": console_count,
                "failed": failed_count,
                "results": results,
            }
        )
    finally:
        cursor.close()


@app.route("/whatsapp", methods=["POST"])
def twilio_whatsapp_webhook():
    """
    Twilio WhatsApp incoming webhook.
    Reads reply: YES keeps member Active; NO marks member as Left and notifies admin.
    """
    # Optional Twilio request signature validation when auth token is configured
    twilio_token = os.getenv("TWILIO_AUTH_TOKEN", "").strip()
    if twilio_token and TwilioValidator is not None:
        signature = request.headers.get("X-Twilio-Signature", "")
        if signature:
            validator = TwilioValidator(twilio_token)
            if not validator.validate(request.url, request.form, signature):
                abort(403)

    raw_from = request.form.get("From", "")
    raw_body = (request.form.get("Body") or "").strip()
    message_sid = request.form.get("MessageSid")
    phone = normalize_phone(raw_from)
    reply_upper = raw_body.upper()

    conn = get_db()
    cursor = conn.cursor(dictionary=True)
    response_text = "Thank you for contacting us. Please reach out to the gym front desk for help."

    try:
        cursor.execute(
            "SELECT id, name, phone, status FROM members WHERE phone = %s",
            (phone,),
        )
        member = cursor.fetchone()

        if member:
            cursor.execute(
                "INSERT INTO message_logs (member_id, phone, direction, message_body, delivery_status, twilio_sid) "
                "VALUES (%s, %s, 'Inbound', %s, 'Received', %s)",
                (member["id"], phone, raw_body, message_sid),
            )

            if reply_upper == "YES":
                cursor.execute("UPDATE members SET status = 'Active' WHERE id = %s", (member["id"],))
                response_text = f"Thank you {member['name']}! Your membership remains Active."
            elif reply_upper == "NO":
                cursor.execute("UPDATE members SET status = 'Left' WHERE id = %s", (member["id"],))
                response_text = (
                    f"We have marked your membership as Left, {member['name']}. "
                    f"You are always welcome back anytime!"
                )
                admin_phone = os.getenv("ADMIN_WHATSAPP_TO", "").strip()
                admin_alert = (
                    f"ADMIN ALERT: Member {member['name']} ({member['phone']}) replied NO on WhatsApp "
                    f"and has been marked as Left."
                )
                if admin_phone:
                    send_whatsapp_message(admin_phone, admin_alert)
                else:
                    print(f"[ADMIN NOTIFICATION] {admin_alert}")
            else:
                response_text = "Please reply YES to continue your membership or NO to leave."
        else:
            cursor.execute(
                "INSERT INTO message_logs (member_id, phone, direction, message_body, delivery_status, twilio_sid) "
                "VALUES (NULL, %s, 'Inbound', %s, 'Received', %s)",
                (phone or "Unknown", raw_body, message_sid),
            )
    finally:
        cursor.close()

    twiml = f'<?xml version="1.0" encoding="UTF-8"?><Response><Message>{response_text}</Message></Response>'
    return Response(twiml, mimetype="application/xml")


@app.route("/api/message-logs", methods=["GET"])
@login_required
def api_message_logs():
    """Return latest outbound and inbound WhatsApp messages."""
    conn = get_db()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            """
            SELECT ml.id, ml.member_id, COALESCE(m.name, 'Unknown') AS member_name,
                   ml.phone, ml.direction, ml.message_body, ml.delivery_status, ml.created_at
            FROM message_logs ml
            LEFT JOIN members m ON ml.member_id = m.id
            ORDER BY ml.id DESC
            LIMIT 25
            """
        )
        return jsonify({"logs": [serialize_row(r) for r in cursor.fetchall()]})
    finally:
        cursor.close()


# ---------------------------------------------------------------------------
# Gym Settings & Admin Password API
# ---------------------------------------------------------------------------
@app.route("/api/settings", methods=["GET"])
@login_required
def api_get_settings():
    return jsonify({"settings": get_gym_settings()})


@app.route("/api/settings", methods=["PUT"])
@login_required
def api_update_settings():
    """Update configurable gym branding so the software can be white-labeled for any gym."""
    payload = request.get_json(silent=True) or {}
    gym_name = (payload.get("gym_name") or "").strip()[:120]
    tagline = (payload.get("tagline") or "").strip()[:180]
    logo_url = (payload.get("logo_url") or "").strip()[:255]
    logo_initials = (payload.get("logo_initials") or "IP").strip().upper()[:4]
    currency_symbol = (payload.get("currency_symbol") or "Rs").strip()[:10]

    if len(gym_name) < 2:
        return jsonify({"error": "Gym name is required."}), 400
    if logo_url and not (logo_url.startswith("https://") or logo_url.startswith("http://") or logo_url.startswith("/")):
        return jsonify({"error": "Logo URL must start with http://, https://, or /."}), 400

    conn = get_db()
    cursor = conn.cursor()
    try:
        cursor.execute("SELECT id FROM gym_settings ORDER BY id ASC LIMIT 1")
        row = cursor.fetchone()
        if row:
            cursor.execute(
                "UPDATE gym_settings SET gym_name=%s, tagline=%s, logo_url=%s, logo_initials=%s, currency_symbol=%s WHERE id=%s",
                (gym_name, tagline, logo_url, logo_initials, currency_symbol, row[0]),
            )
        else:
            cursor.execute(
                "INSERT INTO gym_settings (gym_name, tagline, logo_url, logo_initials, currency_symbol) VALUES (%s, %s, %s, %s, %s)",
                (gym_name, tagline, logo_url, logo_initials, currency_symbol),
            )
        return jsonify({"message": "Gym branding settings saved."})
    finally:
        cursor.close()


@app.route("/api/settings/password", methods=["POST"])
@login_required
def api_change_password():
    """Allow logged-in admin to update their hashed password."""
    payload = request.get_json(silent=True) or {}
    current_pw = payload.get("current_password") or ""
    new_pw = payload.get("new_password") or ""
    if len(new_pw) < 6:
        return jsonify({"error": "New password must be at least 6 characters."}), 400

    conn = get_db()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute("SELECT password_hash FROM admins WHERE id = %s", (session["admin_id"],))
        admin = cursor.fetchone()
        if not admin or not check_password_hash(admin["password_hash"], current_pw):
            return jsonify({"error": "Current password is incorrect."}), 401

        new_hash = generate_password_hash(new_pw, method="pbkdf2:sha256")
        cursor.execute("UPDATE admins SET password_hash = %s WHERE id = %s", (new_hash, session["admin_id"]))
        return jsonify({"message": "Admin password updated."})
    finally:
        cursor.close()


# ---------------------------------------------------------------------------
# Custom Error Pages (404 & 500)
# ---------------------------------------------------------------------------
@app.errorhandler(404)
def not_found_error(error):
    if request.path.startswith("/api/"):
        return jsonify({"error": "Requested resource was not found."}), 404
    return render_template("404.html"), 404


@app.errorhandler(500)
def internal_error(error):
    if request.path.startswith("/api/"):
        return jsonify({"error": "An internal server error occurred."}), 500
    return render_template("500.html"), 500


if __name__ == "__main__":
    port = int(os.getenv("PORT", "5000"))
    debug_mode = os.getenv("FLASK_ENV", "development") == "development"
    app.run(host="0.0.0.0", port=port, debug=debug_mode)
