/**
 * The database the tests use. Tests delete its data, so it must be the throwaway database that
 * ./run-tests.sh starts, never the development one: the URL comes only from TEST_DATABASE_URL,
 * and a database name that does not end in _test is refused.
 */
export function testDatabaseUrl() {
  const value = process.env.TEST_DATABASE_URL;
  if (!value) {
    throw new Error('TEST_DATABASE_URL is not set. Run the tests with ./run-tests.sh.');
  }
  if (!new URL(value).pathname.endsWith('_test')) {
    throw new Error('The test database name must end in _test, because tests delete its data.');
  }
  return value;
}
