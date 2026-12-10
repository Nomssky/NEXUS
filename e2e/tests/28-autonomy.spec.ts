import { test, expect } from '@playwright/test';
import { startNexus } from '../fixtures/nexus';
import { actorHeaders } from '../fixtures/api';

/**
 * Autonomous company black-box coverage: the real binary seeds an office,
 * dispatches goals through the canonical request pipeline and records the
 * employee reports. The harness disables autonomy by default so legacy suites
 * see an undisturbed business; this suite opts in explicitly.
 */
test.describe('Autonomous company', () => {
  test('office seeds rooms and reports completions', async () => {
    const nexus = await startNexus({
      extraEnv: {
        NEXUS_AUTONOMY: 'on',
        NEXUS_SEEDED_PROVIDER_MODE: 'scripted',
      },
    });

    try {
      const headers = actorHeaders(nexus.actorID, nexus.credential);
      const officeURL = `${nexus.baseURL}/api/v1/company/office?business_id=${encodeURIComponent(nexus.businessID)}`;
      const reportsURL = `${nexus.baseURL}/api/v1/company/reports?business_id=${encodeURIComponent(nexus.businessID)}&limit=50`;

      let office: {
        autonomy: { enabled: boolean };
        rooms: Array<{ name: string }>;
      } = { autonomy: { enabled: false }, rooms: [] };
      await expect
        .poll(
          async () => {
            const response = await fetch(officeURL, { headers });
            expect(response.status).toBe(200);
            office = await response.json();
            return office.rooms.length;
          },
          { timeout: 15_000 },
        )
        .toBe(4);

      expect(office.autonomy.enabled).toBe(true);
      expect(office.rooms.map((room) => room.name)).toEqual(
        expect.arrayContaining(['Executive', 'Product', 'Marketing', 'IT']),
      );

      // The first goal cycle completes on a later tick and must land as a
      // durable report visible through the reports read.
      await expect
        .poll(
          async () => {
            const response = await fetch(reportsURL, { headers });
            expect(response.status).toBe(200);
            const body: { reports: unknown[] } = await response.json();
            return body.reports.length;
          },
          { timeout: 30_000, intervals: [500, 1000, 2000] },
        )
        .toBeGreaterThan(0);
    } finally {
      await nexus.dispose();
    }
  });
});
