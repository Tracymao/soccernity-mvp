// Unit specs that page through a list build signed cursors, which need a secret to derive the key from.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'unit-test-jwt-secret-for-cursors';
