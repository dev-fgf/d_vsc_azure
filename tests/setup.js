// Test setup file for Jest
global.console = {
  ...console,
  // Uncomment to ignore specific log levels during testing
  // log: jest.fn(),
  // debug: jest.fn(),
  // info: jest.fn(),
  // warn: jest.fn(),
  // error: jest.fn(),
};

// Mock environment variables for testing
process.env.NODE_ENV = 'test';
process.env.MYSQL_HOST = 'test-mysql-host';
process.env.MYSQL_DATABASE = 'test_db';
process.env.MYSQL_USERNAME = 'test_user';
process.env.MYSQL_PASSWORD = 'test_password';
process.env.GHL_WEBHOOK_SECRET = 'test_webhook_secret';

// Add any global test setup here