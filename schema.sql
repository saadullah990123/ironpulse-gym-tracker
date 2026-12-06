
CREATE DATABASE IF NOT EXISTS gym_management_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE gym_management_db;

-- Drop objects in dependency-safe order for clean re-imports
DROP TRIGGER IF EXISTS trg_after_payment_insert;
DROP TRIGGER IF EXISTS trg_after_payment_update;
DROP PROCEDURE IF EXISTS record_payment;
DROP VIEW IF EXISTS monthly_revenue;
DROP VIEW IF EXISTS pending_fees;

DROP TABLE IF EXISTS message_logs;
DROP TABLE IF EXISTS weight_logs;
DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS attendance;
DROP TABLE IF EXISTS members;
DROP TABLE IF EXISTS trainers;
DROP TABLE IF EXISTS gym_settings;
DROP TABLE IF EXISTS admins;

-- ============================================================================
-- 1. TABLES & CONSTRAINTS
-- Demonstrates: PRIMARY KEY, AUTO_INCREMENT, UNIQUE, NOT NULL, DEFAULT,
--               CHECK, ENUM, and FOREIGN KEY (ON DELETE CASCADE / SET NULL)
-- ============================================================================

-- 1.1 Admins table (Authentication & Role-Based Access)
CREATE TABLE admins (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(120) UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('SuperAdmin', 'Manager') NOT NULL DEFAULT 'SuperAdmin',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 1.2 Gym Settings table (White-label configuration for commercial resale)
CREATE TABLE gym_settings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    gym_name VARCHAR(120) NOT NULL DEFAULT 'IronPulse Fitness',
    tagline VARCHAR(180) NOT NULL DEFAULT 'Strength, Conditioning & Performance',
    logo_url VARCHAR(255) DEFAULT '',
    logo_initials VARCHAR(4) NOT NULL DEFAULT 'IP',
    currency_symbol VARCHAR(10) NOT NULL DEFAULT 'Rs',
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 1.3 Trainers table
CREATE TABLE trainers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    phone VARCHAR(20) UNIQUE,
    speciality VARCHAR(120) NOT NULL,
    monthly_fee DECIMAL(10, 2) NOT NULL DEFAULT 3000.00 CHECK (monthly_fee >= 0),
    capacity INT NOT NULL DEFAULT 10 CHECK (capacity > 0),
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 1.4 Members table
-- FOREIGN KEY to trainers uses ON DELETE SET NULL so removing a trainer
-- does not delete member profiles.
CREATE TABLE members (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    phone VARCHAR(20) NOT NULL UNIQUE,
    age INT NOT NULL CHECK (age > 0 AND age <= 120),
    gender ENUM('Male', 'Female', 'Other') NOT NULL DEFAULT 'Male',
    height_cm DECIMAL(5, 2) NOT NULL CHECK (height_cm > 0),
    starting_weight DECIMAL(5, 2) NOT NULL CHECK (starting_weight > 0),
    current_weight DECIMAL(5, 2) NOT NULL CHECK (current_weight > 0),
    goal ENUM('lose weight', 'gain muscle', 'stay fit') NOT NULL DEFAULT 'stay fit',
    join_date DATE NOT NULL,
    due_date DATE NOT NULL,
    monthly_fee DECIMAL(10, 2) NOT NULL DEFAULT 3000.00 CHECK (monthly_fee >= 0),
    needs_trainer TINYINT(1) NOT NULL DEFAULT 0,
    trainer_id INT NULL,
    trainer_fee DECIMAL(10, 2) NOT NULL DEFAULT 0.00 CHECK (trainer_fee >= 0),
    fee_status ENUM('Pending', 'Paid', 'Verified') NOT NULL DEFAULT 'Pending',
    status ENUM('Active', 'Left') NOT NULL DEFAULT 'Active',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_members_trainer
        FOREIGN KEY (trainer_id) REFERENCES trainers(id)
        ON DELETE SET NULL
        ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 1.5 Attendance table (One check-in per member per day via composite UNIQUE)
-- FOREIGN KEY uses ON DELETE CASCADE so deleting a member removes attendance.
CREATE TABLE attendance (
    id INT AUTO_INCREMENT PRIMARY KEY,
    member_id INT NOT NULL,
    attendance_date DATE NOT NULL,
    check_in_time TIME NOT NULL,
    source ENUM('Admin', 'Self') NOT NULL DEFAULT 'Admin',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_member_daily_attendance (member_id, attendance_date),
    CONSTRAINT fk_attendance_member
        FOREIGN KEY (member_id) REFERENCES members(id)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 1.6 Payments table
-- FOREIGN KEY uses ON DELETE CASCADE so deleting a member cleans up billing logs.
CREATE TABLE payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    member_id INT NOT NULL,
    payment_date DATE NOT NULL,
    amount DECIMAL(10, 2) NOT NULL CHECK (amount >= 0),
    method ENUM('Cash', 'Bank Transfer', 'Easypaisa', 'JazzCash', 'Card') NOT NULL DEFAULT 'Cash',
    status ENUM('Pending', 'Paid', 'Verified') NOT NULL DEFAULT 'Paid',
    notes VARCHAR(255) DEFAULT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_payments_member
        FOREIGN KEY (member_id) REFERENCES members(id)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 1.7 Weight Logs table (Tracks body progress over time)
CREATE TABLE weight_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    member_id INT NOT NULL,
    weight_kg DECIMAL(5, 2) NOT NULL CHECK (weight_kg > 0),
    logged_date DATE NOT NULL,
    notes VARCHAR(255) DEFAULT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_weight_logs_member
        FOREIGN KEY (member_id) REFERENCES members(id)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 1.8 Message Logs table (WhatsApp Outbound Broadcasts & Inbound Replies)
CREATE TABLE message_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    member_id INT NULL,
    phone VARCHAR(20) NOT NULL,
    direction ENUM('Outbound', 'Inbound') NOT NULL DEFAULT 'Outbound',
    message_body TEXT NOT NULL,
    delivery_status ENUM('Sent', 'Console Logged', 'Failed', 'Received') NOT NULL DEFAULT 'Sent',
    twilio_sid VARCHAR(64) DEFAULT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_message_logs_member
        FOREIGN KEY (member_id) REFERENCES members(id)
        ON DELETE CASCADE
        ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ============================================================================
-- 2. INDEXES (Query Optimization)
-- ============================================================================

CREATE INDEX idx_members_phone ON members(phone);
CREATE INDEX idx_members_fee_status ON members(fee_status);
CREATE INDEX idx_members_status ON members(status);
CREATE INDEX idx_payments_payment_date ON payments(payment_date);
CREATE INDEX idx_attendance_date ON attendance(attendance_date);
CREATE INDEX idx_weight_logs_member_date ON weight_logs(member_id, logged_date);

-- ============================================================================
-- 3. VIEWS (Virtual Tables for Reporting)
-- ============================================================================

-- 3.1 Monthly Revenue View (Aggregates payments by Year and Month)
CREATE VIEW monthly_revenue AS
SELECT
    YEAR(p.payment_date) AS revenue_year,
    MONTH(p.payment_date) AS revenue_month,
    DATE_FORMAT(p.payment_date, '%Y-%m') AS month_key,
    DATE_FORMAT(p.payment_date, '%b %Y') AS month_label,
    COUNT(p.id) AS total_transactions,
    SUM(CASE WHEN p.status IN ('Paid', 'Verified') THEN p.amount ELSE 0 END) AS total_revenue,
    SUM(CASE WHEN p.status = 'Verified' THEN p.amount ELSE 0 END) AS verified_revenue
FROM payments p
GROUP BY
    YEAR(p.payment_date),
    MONTH(p.payment_date),
    DATE_FORMAT(p.payment_date, '%Y-%m'),
    DATE_FORMAT(p.payment_date, '%b %Y');

-- 3.2 Pending Fees View (Active members with Pending fee status + Defaulter aging)
CREATE VIEW pending_fees AS
SELECT
    m.id AS member_id,
    m.name,
    m.phone,
    COALESCE(t.name, 'No Trainer') AS trainer_name,
    m.monthly_fee AS gym_fee,
    m.trainer_fee,
    (m.monthly_fee + m.trainer_fee) AS total_due,
    m.due_date,
    DATEDIFF(CURDATE(), m.due_date) AS days_overdue,
    m.fee_status
FROM members m
LEFT JOIN trainers t ON m.trainer_id = t.id
WHERE m.status = 'Active'
  AND m.fee_status = 'Pending'
ORDER BY m.due_date ASC;

-- ============================================================================
-- 4. TRIGGERS (Automated Integrity Rules)
-- ============================================================================

DELIMITER $$

-- 4.1 Trigger: After a new payment is inserted, synchronize the member's fee_status
CREATE TRIGGER trg_after_payment_insert
AFTER INSERT ON payments
FOR EACH ROW
BEGIN
    IF NEW.status IN ('Paid', 'Verified') THEN
        UPDATE members
        SET fee_status = NEW.status
        WHERE id = NEW.member_id;
    END IF;
END$$

-- 4.2 Trigger: After a payment is verified/updated, update the member's fee_status
CREATE TRIGGER trg_after_payment_update
AFTER UPDATE ON payments
FOR EACH ROW
BEGIN
    IF NEW.status <> OLD.status AND NEW.status IN ('Pending', 'Paid', 'Verified') THEN
        UPDATE members
        SET fee_status = NEW.status
        WHERE id = NEW.member_id;
    END IF;
END$$

-- ============================================================================
-- 5. STORED PROCEDURE (Transactional Payment Recording with SAVEPOINT)
-- ============================================================================

CREATE PROCEDURE record_payment(
    IN p_member_id INT,
    IN p_amount DECIMAL(10, 2),
    IN p_method VARCHAR(30)
)
BEGIN
    DECLARE v_member_exists INT DEFAULT 0;

    -- Automatic rollback handler on any SQL exception
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;

    -- Verify member exists
    SELECT COUNT(*) INTO v_member_exists FROM members WHERE id = p_member_id;
    IF v_member_exists = 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Member ID does not exist.';
    END IF;

    IF p_amount < 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Payment amount cannot be negative.';
    END IF;

    -- Savepoint before mutating billing tables
    SAVEPOINT before_payment_insert;

    -- Insert payment row (triggers trg_after_payment_insert as well)
    INSERT INTO payments (member_id, payment_date, amount, method, status, notes)
    VALUES (p_member_id, CURDATE(), p_amount, p_method, 'Paid', 'Recorded via stored procedure');

    -- Update member fee status and extend due date by 1 month
    UPDATE members
    SET fee_status = 'Paid',
        due_date = DATE_ADD(GREATEST(due_date, CURDATE()), INTERVAL 1 MONTH)
    WHERE id = p_member_id;

    COMMIT;
END$$

DELIMITER ;

-- ============================================================================
-- 6. DATABASE SECURITY (DCL: CREATE USER, GRANT, REVOKE, FLUSH PRIVILEGES)
-- Creates a least-privilege application account instead of using root.
-- ============================================================================

CREATE USER IF NOT EXISTS 'gym_app'@'localhost' IDENTIFIED BY 'GymApp_Secure#2026';

GRANT SELECT, INSERT, UPDATE, DELETE, EXECUTE
    ON gym_management_db.*
    TO 'gym_app'@'localhost';

FLUSH PRIVILEGES;

-- ============================================================================
-- 7. SEED DATA (1 Admin, Settings, 3 Trainers, 12 Members, Multi-Year Payments)
-- Default Demo Admin Login -> username: admin | password: admin123
-- Change this immediately via Settings -> Change Admin Password.
-- ============================================================================

INSERT INTO admins (username, full_name, email, password_hash, role) VALUES
('admin', 'Saad Ullah', 'admin@ironpulse.gym', 'pbkdf2:sha256:1000000$phtlT2xEAFuuCaGJ$fe4daf40be5450471a8fd842c5ad17d6e0bf48d7b2e8ad056e6e4b53d3f94c7d', 'SuperAdmin');

INSERT INTO gym_settings (gym_name, tagline, logo_url, logo_initials, currency_symbol) VALUES
('IronPulse Fitness', 'Strength, Conditioning & Performance', '', 'IP', 'Rs');

INSERT INTO trainers (name, phone, speciality, monthly_fee, capacity, is_active) VALUES
('Coach Hamza Tariq', '+923001112233', 'Strength & Hypertrophy', 3500.00, 12, 1),
('Coach Ayesha Khan', '+923214445566', 'Fat Loss & HIIT', 3000.00, 10, 1),
('Coach Bilal Ahmed', '+923337778899', 'Functional Mobility & Rehab', 4000.00, 8, 1);

INSERT INTO members (
    name, phone, age, gender, height_cm, starting_weight, current_weight,
    goal, join_date, due_date, monthly_fee, needs_trainer, trainer_id,
    trainer_fee, fee_status, status
) VALUES
('Ali Raza', '+923011234501', 26, 'Male', 176.00, 88.50, 81.20, 'lose weight', '2025-09-01', DATE_SUB(CURDATE(), INTERVAL 18 DAY), 3000.00, 1, 2, 3000.00, 'Pending', 'Active'),
('Usman Farooq', '+923011234502', 23, 'Male', 180.00, 64.00, 71.50, 'gain muscle', '2025-10-15', DATE_ADD(CURDATE(), INTERVAL 12 DAY), 3000.00, 1, 1, 3500.00, 'Verified', 'Active'),
('Sara Malik', '+923011234503', 29, 'Female', 164.00, 70.00, 63.40, 'lose weight', '2025-11-05', DATE_ADD(CURDATE(), INTERVAL 5 DAY), 3000.00, 1, 2, 3000.00, 'Paid', 'Active'),
('Zainab Noor', '+923011234504', 25, 'Female', 168.00, 58.00, 58.60, 'stay fit', '2026-01-10', DATE_SUB(CURDATE(), INTERVAL 11 DAY), 2500.00, 0, NULL, 0.00, 'Pending', 'Active'),
('Hassan Javed', '+923011234505', 31, 'Male', 174.00, 96.00, 87.00, 'lose weight', '2025-07-12', DATE_SUB(CURDATE(), INTERVAL 25 DAY), 3000.00, 1, 2, 3000.00, 'Pending', 'Active'),
('Omar Siddiqui', '+923011234506', 22, 'Male', 182.00, 68.50, 74.80, 'gain muscle', '2025-08-20', DATE_ADD(CURDATE(), INTERVAL 19 DAY), 3500.00, 1, 1, 3500.00, 'Verified', 'Active'),
('Fatima Zahra', '+923011234507', 27, 'Female', 160.00, 62.00, 59.00, 'stay fit', '2026-02-01', DATE_ADD(CURDATE(), INTERVAL 8 DAY), 2500.00, 0, NULL, 0.00, 'Paid', 'Active'),
('Danish Iqbal', '+923011234508', 34, 'Male', 178.00, 84.00, 81.50, 'stay fit', '2025-12-01', DATE_SUB(CURDATE(), INTERVAL 6 DAY), 3000.00, 1, 3, 4000.00, 'Pending', 'Active'),
('Maham Tariq', '+923011234509', 24, 'Female', 166.00, 54.00, 57.20, 'gain muscle', '2026-03-04', DATE_ADD(CURDATE(), INTERVAL 22 DAY), 3000.00, 1, 1, 3500.00, 'Verified', 'Active'),
('Kamran Akmal', '+923011234510', 38, 'Male', 172.00, 92.00, 89.40, 'lose weight', '2024-11-10', DATE_SUB(CURDATE(), INTERVAL 14 DAY), 3000.00, 0, NULL, 0.00, 'Pending', 'Active'),
('Sanaullah Butt', '+923011234511', 28, 'Male', 175.00, 77.00, 76.20, 'stay fit', '2026-04-01', DATE_ADD(CURDATE(), INTERVAL 15 DAY), 2800.00, 0, NULL, 0.00, 'Verified', 'Active'),
('Hira Aslam', '+923011234512', 30, 'Female', 163.00, 67.00, 65.50, 'lose weight', '2025-05-14', DATE_SUB(CURDATE(), INTERVAL 30 DAY), 3000.00, 0, NULL, 0.00, 'Left', 'Left');

-- Seed multi-year and current-year payments so Monthly/Yearly revenue charts are populated
INSERT INTO payments (member_id, payment_date, amount, method, status, notes) VALUES
(1, '2024-11-05', 6000.00, 'Cash', 'Verified', 'Nov 2024 membership + trainer'),
(10, '2024-12-10', 3000.00, 'Bank Transfer', 'Verified', 'Dec 2024 membership'),
(5, '2025-08-12', 6000.00, 'Easypaisa', 'Verified', 'Aug 2025 membership + trainer'),
(6, '2025-10-20', 7000.00, 'Card', 'Verified', 'Oct 2025 membership + trainer'),
(2, '2025-12-15', 6500.00, 'JazzCash', 'Verified', 'Dec 2025 membership + trainer'),
(2, CONCAT(YEAR(CURDATE()), '-01-15'), 6500.00, 'Bank Transfer', 'Verified', 'January billing'),
(6, CONCAT(YEAR(CURDATE()), '-02-18'), 7000.00, 'Card', 'Verified', 'February billing'),
(3, CONCAT(YEAR(CURDATE()), '-03-08'), 6000.00, 'Easypaisa', 'Verified', 'March billing'),
(9, CONCAT(YEAR(CURDATE()), '-04-04'), 6500.00, 'JazzCash', 'Verified', 'April billing'),
(11, CONCAT(YEAR(CURDATE()), '-05-02'), 2800.00, 'Cash', 'Verified', 'May billing'),
(2, DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 2 MONTH), '%Y-%m-10'), 6500.00, 'Bank Transfer', 'Verified', 'Prior cycle payment'),
(6, DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), '%Y-%m-14'), 7000.00, 'Card', 'Verified', 'Last month payment'),
(3, DATE_FORMAT(CURDATE(), '%Y-%m-02'), 6000.00, 'Easypaisa', 'Paid', 'Current month pending verification'),
(7, DATE_FORMAT(CURDATE(), '%Y-%m-03'), 2500.00, 'Cash', 'Paid', 'Current month cash payment'),
(9, CURDATE(), 6500.00, 'Bank Transfer', 'Verified', 'Today verified payment'),
(11, CURDATE(), 2800.00, 'JazzCash', 'Verified', 'Today membership renewal');

-- Seed attendance records (today + recent days in current month)
INSERT INTO attendance (member_id, attendance_date, check_in_time, source) VALUES
(1, DATE_SUB(CURDATE(), INTERVAL 3 DAY), '07:15:00', 'Admin'),
(2, DATE_SUB(CURDATE(), INTERVAL 3 DAY), '08:05:00', 'Self'),
(3, DATE_SUB(CURDATE(), INTERVAL 2 DAY), '09:30:00', 'Admin'),
(6, DATE_SUB(CURDATE(), INTERVAL 2 DAY), '17:45:00', 'Self'),
(2, DATE_SUB(CURDATE(), INTERVAL 1 DAY), '08:12:00', 'Self'),
(3, DATE_SUB(CURDATE(), INTERVAL 1 DAY), '09:20:00', 'Admin'),
(7, DATE_SUB(CURDATE(), INTERVAL 1 DAY), '18:05:00', 'Admin'),
(9, DATE_SUB(CURDATE(), INTERVAL 1 DAY), '18:30:00', 'Self'),
(2, CURDATE(), '07:45:00', 'Self'),
(3, CURDATE(), '08:15:00', 'Admin'),
(6, CURDATE(), '09:00:00', 'Self'),
(9, CURDATE(), '10:20:00', 'Admin'),
(11, CURDATE(), '11:05:00', 'Self');

-- Seed weight logs for body progress charts
INSERT INTO weight_logs (member_id, weight_kg, logged_date, notes) VALUES
(1, 88.50, DATE_SUB(CURDATE(), INTERVAL 120 DAY), 'Initial assessment'),
(1, 86.20, DATE_SUB(CURDATE(), INTERVAL 90 DAY), 'Month 1 check-in'),
(1, 84.10, DATE_SUB(CURDATE(), INTERVAL 60 DAY), 'Month 2 check-in'),
(1, 82.60, DATE_SUB(CURDATE(), INTERVAL 30 DAY), 'Month 3 check-in'),
(1, 81.20, DATE_SUB(CURDATE(), INTERVAL 5 DAY), 'Latest weigh-in'),
(2, 64.00, DATE_SUB(CURDATE(), INTERVAL 90 DAY), 'Initial assessment'),
(2, 66.80, DATE_SUB(CURDATE(), INTERVAL 60 DAY), 'Clean bulk phase 1'),
(2, 69.20, DATE_SUB(CURDATE(), INTERVAL 30 DAY), 'Strength block PRs'),
(2, 71.50, DATE_SUB(CURDATE(), INTERVAL 3 DAY), 'Latest weigh-in'),
(3, 70.00, DATE_SUB(CURDATE(), INTERVAL 75 DAY), 'Initial assessment'),
(3, 67.30, DATE_SUB(CURDATE(), INTERVAL 45 DAY), 'Cardio + deficit'),
(3, 65.10, DATE_SUB(CURDATE(), INTERVAL 20 DAY), 'Steady fat loss'),
(3, 63.40, DATE_SUB(CURDATE(), INTERVAL 2 DAY), 'Latest weigh-in');

-- Seed message logs
INSERT INTO message_logs (member_id, phone, direction, message_body, delivery_status, twilio_sid) VALUES
(1, '+923011234501', 'Outbound', 'Hi Ali Raza, your gym fee of Rs 6000 is pending. Please deposit it. Reply YES to continue your gym or NO to leave.', 'Console Logged', NULL),
(2, '+923011234502', 'Inbound', 'YES', 'Received', 'SM_DEMO_001');
