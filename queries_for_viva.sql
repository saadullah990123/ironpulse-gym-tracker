-- ============================================================================
-- IronPulse Gym Management System - SQL Queries for DBMS Viva Presentation
-- Each query demonstrates a specific SQL / Relational Database concept.
-- ============================================================================

USE gym_management_db;

-- 1. INNER JOIN: List active members who have an assigned personal trainer and show combined monthly fee.
SELECT m.id, m.name AS member_name, t.name AS trainer_name, t.speciality, m.monthly_fee, m.trainer_fee, (m.monthly_fee + m.trainer_fee) AS total_fee
FROM members m
INNER JOIN trainers t ON m.trainer_id = t.id
WHERE m.status = 'Active';

-- 2. LEFT JOIN: List all active members including those without a trainer, plus their latest payment date.
SELECT m.id, m.name, m.phone, COALESCE(t.name, 'Self-Guided') AS trainer_name, MAX(p.payment_date) AS last_paid_on
FROM members m
LEFT JOIN trainers t ON m.trainer_id = t.id
LEFT JOIN payments p ON m.id = p.member_id
WHERE m.status = 'Active'
GROUP BY m.id, m.name, m.phone, t.name;

-- 3. Aggregate Functions (COUNT, SUM, AVG, MAX, MIN) with GROUP BY & HAVING: Monthly revenue report for months exceeding Rs 5,000.
SELECT DATE_FORMAT(payment_date, '%Y-%m') AS billing_month, COUNT(*) AS payment_count, SUM(amount) AS total_revenue, ROUND(AVG(amount), 2) AS avg_payment, MIN(amount) AS min_payment, MAX(amount) AS max_payment
FROM payments
WHERE status IN ('Paid', 'Verified')
GROUP BY DATE_FORMAT(payment_date, '%Y-%m')
HAVING SUM(amount) > 5000
ORDER BY billing_month DESC;

-- 4. Trainer Utilization & Revenue Report: Count assigned members and sum trainer fee revenue per trainer using LEFT JOIN and GROUP BY.
SELECT t.id, t.name AS trainer_name, t.speciality, t.capacity, COUNT(m.id) AS assigned_members, COALESCE(SUM(m.trainer_fee), 0) AS monthly_trainer_revenue
FROM trainers t
LEFT JOIN members m ON t.id = m.trainer_id AND m.status = 'Active'
GROUP BY t.id, t.name, t.speciality, t.capacity
ORDER BY assigned_members DESC;

-- 5. Date & Time Functions (CURDATE, MONTH, YEAR, LAST_DAY): Count each member's attendance within the current calendar month.
SELECT m.id, m.name, COUNT(a.id) AS days_present_this_month, DAY(LAST_DAY(CURDATE())) AS total_days_in_month
FROM members m
LEFT JOIN attendance a ON m.id = a.member_id AND MONTH(a.attendance_date) = MONTH(CURDATE()) AND YEAR(a.attendance_date) = YEAR(CURDATE())
WHERE m.status = 'Active'
GROUP BY m.id, m.name
ORDER BY days_present_this_month DESC;

-- 6. Subquery (NOT IN): Find active members who have never attended the gym during the current month.
SELECT id, name, phone, join_date, fee_status
FROM members
WHERE status = 'Active'
  AND id NOT IN (
      SELECT DISTINCT member_id
      FROM attendance
      WHERE MONTH(attendance_date) = MONTH(CURDATE())
        AND YEAR(attendance_date) = YEAR(CURDATE())
  );

-- 7. Top 5 Defaulters using DATEDIFF(): Retrieve active members with Pending fees sorted by most days overdue.
SELECT id, name, phone, (monthly_fee + trainer_fee) AS total_due, due_date, DATEDIFF(CURDATE(), due_date) AS days_overdue
FROM members
WHERE status = 'Active' AND fee_status = 'Pending'
ORDER BY due_date ASC
LIMIT 5;

-- 8. View Query: Query the pre-built monthly_revenue view for the current year.
SELECT month_label, total_transactions, total_revenue, verified_revenue
FROM monthly_revenue
WHERE revenue_year = YEAR(CURDATE())
ORDER BY revenue_month ASC;

-- 9. Transaction with SAVEPOINT & ROLLBACK demonstration: Record a payment atomically and demonstrate partial rollback safety.
START TRANSACTION;
INSERT INTO payments (member_id, payment_date, amount, method, status, notes)
VALUES (1, CURDATE(), 6000.00, 'Cash', 'Paid', 'Viva transaction test');
SAVEPOINT sp_after_insert;
UPDATE members SET fee_status = 'Paid', due_date = DATE_ADD(CURDATE(), INTERVAL 1 MONTH) WHERE id = 1;
-- If an audit check fails, we could execute: ROLLBACK TO SAVEPOINT sp_after_insert;
COMMIT;

-- 10. Stored Procedure Call: Execute the transactional record_payment procedure.
CALL record_payment(4, 2500.00, 'Easypaisa');

-- 11. Aggregate Average Attendance: Compute the average monthly visits per active member.
SELECT ROUND(AVG(visit_count), 2) AS avg_monthly_attendance_per_member
FROM (
    SELECT m.id, COUNT(a.id) AS visit_count
    FROM members m
    LEFT JOIN attendance a ON m.id = a.member_id AND MONTH(a.attendance_date) = MONTH(CURDATE()) AND YEAR(a.attendance_date) = YEAR(CURDATE())
    WHERE m.status = 'Active'
    GROUP BY m.id
) AS monthly_counts;

-- 12. CASCADE Delete Verification: Deleting a member inside a transaction automatically deletes attendance, payments, weight_logs, and message_logs.
START TRANSACTION;
DELETE FROM members WHERE id = 12;
ROLLBACK; -- Rolled back here so seed data stays intact during viva demo; use COMMIT in production.
