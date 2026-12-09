process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET = "test-access-secret-not-for-production-use-0001";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-not-for-production-use-0001";
process.env.LOGIN_RATE_LIMIT_MAX = "1000";
process.env.MAIL_DRIVER = "console";
process.env.SESSION_IDLE_TIMEOUT_MINUTES = "45";
process.env.BOOTSTRAP_OWNER_EMAIL = "test@whatsapp-crm.local";
process.env.BOOTSTRAP_OWNER_PASSWORD = "SuperSecretKey1234567890abcdefGHI"; // 32+ chars
process.env.WHATSAPP_SESSION_ENCRYPTION_KEY =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"; // 64 hex chars
