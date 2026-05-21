import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import rocketsExpected from '../fixtures/rockets.expected.json' with { type: 'json' };
import rocketsInput from '../fixtures/rockets.input.json' with { type: 'json' };

type RocketPayload = {
  name: string;
  capacity: number;
  range: 'Earth' | 'Moon' | 'Mars';
};

const timestamp = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

function withUniqueName(rocket: RocketPayload): RocketPayload {
  return {
    ...rocket,
    name: `${rocket.name} ${timestamp()}`,
  };
}

async function createRocket(request: APIRequestContext, rocket: RocketPayload) {
  const response = await request.post('http://localhost:8080/rockets', {
    data: rocket,
  });

  expect(response.ok()).toBeTruthy();
  return response.json();
}

async function openRocketsView(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Rockets' })).toHaveAttribute('aria-pressed', 'true');
}

async function submitRocketForm(page: Page, rocket: RocketPayload, buttonName: 'Register' | 'Update') {
  await page.getByLabel('Name').fill(rocket.name);
  await page.getByLabel('Capacity (1-9)').fill(String(rocket.capacity));
  await page.getByLabel('Range').selectOption(rocket.range);
  await page.locator('form').getByRole('button', { name: buttonName }).click();
}

test.describe('Rockets spec verification', () => {
  test('registers a new rocket and shows it in the catalog', async ({ page }) => {
    const rocket = withUniqueName(rocketsInput.createRocket as RocketPayload);

    await openRocketsView(page);

    await test.step('register the rocket from the UI', async () => {
      await submitRocketForm(page, rocket, 'Register');
    });

    await test.step('verify the new catalog entry', async () => {
      const card = page.locator('.rocket-card').filter({ has: page.getByRole('heading', { name: rocket.name }) });

      await expect(page.getByRole('heading', { name: rocket.name })).toBeVisible();
      await expect(card).toContainText(rocketsExpected.createRocket.capacityText);
      await expect(card).toContainText(rocketsExpected.createRocket.range);
      await expect(card).toContainText(rocketsExpected.createRocket.status);
    });
  });

  test('shows all registered rockets in the catalog', async ({ page, request }) => {
    const rockets = (rocketsInput.catalogRockets as RocketPayload[]).map(withUniqueName);

    for (const rocket of rockets) {
      await createRocket(request, rocket);
    }

    await openRocketsView(page);

    await test.step('verify every seeded rocket is visible', async () => {
      for (const rocket of rockets) {
        await expect(page.getByRole('heading', { name: rocket.name })).toBeVisible();
      }
    });
  });

  test('updates rocket operational data and reflects the change in the catalog', async ({ page, request }) => {
    const created = await createRocket(request, withUniqueName(rocketsInput.createRocket as RocketPayload));
    const updatedRocket = {
      ...(rocketsInput.updateRocket as RocketPayload),
      name: `${(rocketsInput.updateRocket as RocketPayload).name} ${timestamp()}`,
    };

    await openRocketsView(page);

    await test.step('open the edit form from the rocket card', async () => {
      const card = page.locator('.rocket-card').filter({ has: page.getByRole('heading', { name: created.name }) });
      await card.getByRole('button', { name: 'Update' }).click();
      await expect(page.getByRole('heading', { name: 'Update Rocket' })).toBeVisible();
    });

    await test.step('save the updated values', async () => {
      await submitRocketForm(page, updatedRocket, 'Update');
    });

    await test.step('verify the updated catalog entry', async () => {
      const card = page.locator('.rocket-card').filter({ has: page.getByRole('heading', { name: updatedRocket.name }) });

      await expect(page.getByRole('heading', { name: updatedRocket.name })).toBeVisible();
      await expect(card).toContainText(rocketsExpected.updateRocket.capacityText);
      await expect(card).toContainText(rocketsExpected.updateRocket.range);
    });
  });

  test('decommissioned rockets are marked and become unavailable for future launches', async ({ page, request }) => {
    const rocket = await createRocket(request, withUniqueName(rocketsInput.createRocket as RocketPayload));

    await openRocketsView(page);

    await test.step('decommission the rocket from the catalog', async () => {
      const card = page.locator('.rocket-card').filter({ has: page.getByRole('heading', { name: rocket.name }) });
      await card.getByRole('button', { name: 'Decommission' }).click();
      await expect(card).toContainText(rocketsExpected.decommission.status);
    });

    await test.step('verify it cannot be selected for a future launch', async () => {
      await page.getByRole('button', { name: 'Launches' }).click();
      await expect(page.getByRole('heading', { name: 'Schedule Launch' })).toBeVisible();
      await expect(page.getByLabel('Rocket')).not.toContainText(rocket.name);
    });
  });

  test('returns an error message when invalid rocket data is submitted', async ({ request }) => {
    const response = await request.post('http://localhost:8080/rockets', {
      data: rocketsInput.invalidRocket,
    });

    expect(response.status()).toBe(rocketsExpected.invalidRocket.status);

    const body = await response.text();
    expect(body.trim().length > 0).toBe(rocketsExpected.invalidRocket.requiresMessage);
  });

  test('returns not found when a rocket id does not exist', async ({ request }) => {
    const response = await request.get(`http://localhost:8080/rockets/${rocketsInput.nonexistentId}`);

    expect(response.status()).toBe(rocketsExpected.notFound.status);
  });
});