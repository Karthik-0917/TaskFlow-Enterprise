import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-db-suite-secret-key';
process.env.DEMO_SEED_PASSWORD = 'TestDemoSeed!2026';
process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD = 'TestSuperAdmin!2026';

const { connectDatabase, disconnectDatabase } = await import('../src/config/db.js');
const { maskMongoUri } = await import('../src/config/env.js');
const { seedDatabase } = await import('../src/utils/seed.js');
const { Company } = await import('../src/models/Company.js');
const { User } = await import('../src/models/User.js');
const { CompanyRegistration } = await import('../src/models/CompanyRegistration.js');

let mongod;
let mongoUri;

before(async () => {
  mongod = await MongoMemoryServer.create();
  mongoUri = mongod.getUri();
});

after(async () => {
  await disconnectDatabase();
  if (mongod) await mongod.stop();
});

describe('Batch 1 — Persistent MongoDB Connectivity & Idempotent Seeding', () => {
  it('masks credentials in MongoDB connection URIs', () => {
    const masked = maskMongoUri(
      'mongodb+srv://atlasAdmin:SuperSecretPass!@cluster0.abcd.mongodb.net/taskflow_enterprise'
    );
    assert.equal(
      masked,
      'mongodb+srv://***:***@cluster0.abcd.mongodb.net/taskflow_enterprise'
    );
    assert.ok(!masked.includes('SuperSecretPass'));
  });

  it('rejects placeholder Atlas URIs with a clear message', async () => {
    await assert.rejects(
      () =>
        connectDatabase(
          'mongodb+srv://<db_username>:<db_password>@<cluster-host>/taskflow_enterprise'
        ),
      /placeholder values/i
    );
  });

  it('masks credentials when reporting an unreachable MongoDB error', async () => {
    await assert.rejects(
      () => connectDatabase('mongodb://myuser:MySecret99@127.0.0.1:1/taskflow_enterprise'),
      (err) => {
        assert.match(err.message, /Failed to connect to MongoDB/);
        assert.ok(!err.message.includes('MySecret99'));
        return true;
      }
    );
  });

  it('seeds idempotently without duplicating records or overwriting user data, and supports deliberate reset', async () => {
    await connectDatabase(mongoUri);
    const first = await seedDatabase({ reset: true });
    assert.equal(first.skipped, false);

    const initialCompanyCount = await Company.countDocuments();
    const initialUserCount = await User.countDocuments();

    // Simulate user-created record added after initial seed
    await CompanyRegistration.create({
      companyName: 'Persistent Org',
      desiredSlug: 'persistent-org',
      businessEmail: 'owner@persistent-demo.local',
      contactName: 'Alex Mercer',
      status: 'pending',
    });

    // Running seedDatabase() again without reset must be a safe no-op
    const second = await seedDatabase({ reset: false });
    assert.equal(second.skipped, true);
    assert.equal(await Company.countDocuments(), initialCompanyCount);
    assert.equal(await User.countDocuments(), initialUserCount);
    assert.ok(await CompanyRegistration.exists({ desiredSlug: 'persistent-org' }));

    // Deliberate reset rebuilds baseline cleanly
    const resetRun = await seedDatabase({ reset: true });
    assert.equal(resetRun.skipped, false);
    assert.equal(await CompanyRegistration.exists({ desiredSlug: 'persistent-org' }), null);
    assert.equal(await Company.countDocuments(), initialCompanyCount);
  });

  it('persists records across simulated backend disconnect and reconnect', async () => {
    await connectDatabase(mongoUri);
    await CompanyRegistration.create({
      companyName: 'Restart Survival Co',
      desiredSlug: 'restart-survival-co',
      businessEmail: 'ops@restart-demo.local',
      contactName: 'Samira Cruz',
      status: 'pending',
    });

    // Simulate backend process stop + restart against the same persistent MongoDB URI
    await disconnectDatabase();
    await connectDatabase(mongoUri);

    const survived = await CompanyRegistration.findOne({
      desiredSlug: 'restart-survival-co',
    }).lean();
    assert.ok(survived);
    assert.equal(survived.companyName, 'Restart Survival Co');
  });

  it('requires DEMO_SEED_PASSWORD and BOOTSTRAP_SUPER_ADMIN_PASSWORD when seeding without falling back to weak defaults', async () => {
    await connectDatabase(mongoUri);
    await assert.rejects(
      () => seedDatabase({ reset: true, demoPassword: '' }),
      /DEMO_SEED_PASSWORD/
    );
    await assert.rejects(
      () =>
        seedDatabase({
          reset: true,
          demoPassword: 'ValidDemoPassword!1',
          superAdminPassword: '',
        }),
      /BOOTSTRAP_SUPER_ADMIN_PASSWORD/
    );
  });

  it('enforces BOOTSTRAP_SUPER_ADMIN_PASSWORD when loading config in production mode', async () => {
    const { execFile } = await import('node:child_process');
    const { promisify } = await import('node:util');
    const execFileAsync = promisify(execFile);

    await assert.rejects(
      () =>
        execFileAsync(process.execPath, ['-e', "import('./src/config/env.js')"], {
          env: {
            ...process.env,
            NODE_ENV: 'production',
            JWT_SECRET: 'valid-production-jwt-secret-key-at-least-32-chars',
            BOOTSTRAP_SUPER_ADMIN_PASSWORD: '',
          },
        }),
      /BOOTSTRAP_SUPER_ADMIN_PASSWORD/
    );
  });
});
