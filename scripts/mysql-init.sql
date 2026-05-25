-- VisionNxt DSMS — MySQL initialization
-- This runs once when the MySQL container first starts.
-- Prisma migrations will create the actual tables; this just ensures DB exists.

CREATE DATABASE IF NOT EXISTS visionnxt CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
GRANT ALL PRIVILEGES ON visionnxt.* TO 'dsms'@'%';
FLUSH PRIVILEGES;
