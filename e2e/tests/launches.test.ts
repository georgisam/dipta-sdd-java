import { expect, test, type APIRequestContext } from '@playwright/test';
import launchesExpected from '../fixtures/launches.expected.json' with { type: 'json' };
import launchesInput from '../fixtures/launches.input.json' with { type: 'json' };

type RocketPayload = {
  name: string;
  capacity: number;
  range: 'Earth' | 'Moon' | 'Mars';
};

type LaunchPayload = {
  rocketId: string;
  launchTime: string;
  pricePerTicket: number;
  minimumOccupancy: number;
  status?: 'created' | 'confirmed' | 'completed' | 'cancelled';
};

type LaunchResponse = Required<LaunchPayload> & {
  id: string;
};

const backendUrl = 'http://localhost:8080';

const suffix = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

function uniqueRocket(rocket: RocketPayload): RocketPayload {
  return {
    ...rocket,
    name: `${rocket.name} ${suffix()}`,
  };
}

async function createRocket(request: APIRequestContext, rocket: RocketPayload) {
  const response = await request.post(`${backendUrl}/rockets`, {
    data: rocket,
  });

  expect(response.ok()).toBeTruthy();
  return response.json();
}

async function createLaunch(request: APIRequestContext, launch: LaunchPayload) {
  const response = await request.post(`${backendUrl}/api/launches`, {
    data: launch,
  });

  expect(response.ok()).toBeTruthy();
  return response.json() as Promise<LaunchResponse>;
}

test.describe('Launches spec verification', () => {
  test('creates a launch with created status and returns it in the launches list', async ({ request }) => {
    const rocket = await createRocket(request, uniqueRocket(launchesInput.createRocket as RocketPayload));
    const created = await createLaunch(request, {
      ...(launchesInput.createLaunch as Omit<LaunchPayload, 'rocketId'>),
      rocketId: rocket.id,
    });

    expect(created.status).toBe(launchesExpected.createLaunch.status);
    expect(created.rocketId).toBe(rocket.id);

    const listResponse = await request.get(`${backendUrl}/api/launches`);
    expect(listResponse.ok()).toBeTruthy();

    const launches = (await listResponse.json()) as LaunchResponse[];
    expect(launches.some((launch) => launch.id === created.id)).toBeTruthy();
  });

  test('persists launch updates including status changes', async ({ request }) => {
    const rocket = await createRocket(request, uniqueRocket(launchesInput.createRocket as RocketPayload));
    const created = await createLaunch(request, {
      ...(launchesInput.createLaunch as Omit<LaunchPayload, 'rocketId'>),
      rocketId: rocket.id,
    });

    const updatePayload: LaunchPayload = {
      rocketId: rocket.id,
      launchTime: launchesInput.updateLaunch.launchTime,
      pricePerTicket: launchesInput.updateLaunch.pricePerTicket,
      minimumOccupancy: launchesInput.updateLaunch.minimumOccupancy,
      status: launchesInput.updateLaunch.status as LaunchPayload['status'],
    };

    const updateResponse = await request.patch(`${backendUrl}/api/launches/${created.id}`, {
      data: updatePayload,
    });

    expect(updateResponse.ok()).toBeTruthy();

    const updated = (await updateResponse.json()) as LaunchResponse;
    expect(updated.status).toBe(launchesExpected.updateLaunch.status);
    expect(updated.pricePerTicket).toBe(launchesInput.updateLaunch.pricePerTicket);

    const getResponse = await request.get(`${backendUrl}/api/launches/${created.id}`);
    expect(getResponse.ok()).toBeTruthy();

    const persisted = (await getResponse.json()) as LaunchResponse;
    expect(persisted.status).toBe(launchesExpected.updateLaunch.status);
    expect(persisted.pricePerTicket).toBe(launchesInput.updateLaunch.pricePerTicket);
  });

  test('rejects further updates after a launch is cancelled', async ({ request }) => {
    const rocket = await createRocket(request, uniqueRocket(launchesInput.createRocket as RocketPayload));
    const created = await createLaunch(request, {
      ...(launchesInput.createLaunch as Omit<LaunchPayload, 'rocketId'>),
      rocketId: rocket.id,
    });

    const cancelResponse = await request.patch(`${backendUrl}/api/launches/${created.id}`, {
      data: {
        rocketId: created.rocketId,
        launchTime: created.launchTime,
        pricePerTicket: created.pricePerTicket,
        minimumOccupancy: created.minimumOccupancy,
        status: launchesExpected.cancelledLaunch.status,
      } satisfies LaunchPayload,
    });

    expect(cancelResponse.ok()).toBeTruthy();

    const rejectedUpdate = await request.patch(`${backendUrl}/api/launches/${created.id}`, {
      data: {
        rocketId: created.rocketId,
        launchTime: launchesInput.updateLaunch.launchTime,
        pricePerTicket: launchesInput.updateLaunch.pricePerTicket,
        minimumOccupancy: launchesInput.updateLaunch.minimumOccupancy,
        status: launchesInput.updateLaunch.status as LaunchPayload['status'],
      } satisfies LaunchPayload,
    });

    expect(rejectedUpdate.status()).toBe(launchesExpected.cancelledLaunch.updateStatus);

    const persistedResponse = await request.get(`${backendUrl}/api/launches/${created.id}`);
    expect(persistedResponse.ok()).toBeTruthy();

    const persisted = (await persistedResponse.json()) as LaunchResponse;
    expect(persisted.status).toBe(launchesExpected.cancelledLaunch.status);
    expect(persisted.pricePerTicket).toBe(created.pricePerTicket);
  });

  test('requires a valid rocket id when scheduling a launch', async ({ request }) => {
    const response = await request.post(`${backendUrl}/api/launches`, {
      data: {
        ...(launchesInput.createLaunch as Omit<LaunchPayload, 'rocketId'>),
        rocketId: launchesInput.invalidRocketId,
      },
    });

    expect(response.status()).toBe(launchesExpected.invalidRocketId.status);
  });
});