const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const supertest = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');
const connectDB = require('../config/db');
const Product = require('../models/Product');
const InventoryMovement = require('../models/InventoryMovement');

const api = supertest(app);
let product;

before(async () => {
  await connectDB();
  if (mongoose.connection.name !== 'pos_test') {
    throw new Error(`Tests must run on pos_test, got ${mongoose.connection.name}`);
  }
  await Product.init();
  await InventoryMovement.init();
});

beforeEach(async () => {
  await Product.deleteMany({});
  await InventoryMovement.deleteMany({});
  product = await Product.create({
    name: 'Audit Product',
    barcode: 'AUDIT-1',
    priceInCentavos: 1000,
    stock: 10,
  });
});

after(async () => {
  await mongoose.connection.close();
});

const send = (action, quantity) =>
  api
    .post(`/api/inventory/${product.id}/${action}`)
    .send({ quantity, reason: 'audit' });

const stockNow = async () => (await Product.findById(product.id)).stock;

// Each movement must add up, start where the previous one ended,
// and the last one must match the product's current stock.
const assertLedger = async (openingStock, expectedCount) => {
  const movements = await InventoryMovement.find({ product: product.id });
  assert.strictEqual(movements.length, expectedCount);

  let stock = openingStock;
  const remaining = [...movements];
  while (remaining.length > 0) {
    const index = remaining.findIndex((m) => m.stockBefore === stock);
    assert.notStrictEqual(index, -1, `no movement starts at stock ${stock}`);
    const [movement] = remaining.splice(index, 1);
    assert.strictEqual(movement.stockAfter, movement.stockBefore + movement.quantity);
    stock = movement.stockAfter;
  }
  assert.strictEqual(await stockNow(), stock);
};

describe('ledger consistency', () => {
  test('stock matches history after mixed operations', async () => {
    assert.strictEqual((await send('restock', 5)).status, 201);
    assert.strictEqual((await send('damage', 3)).status, 201);
    assert.strictEqual((await send('restock', 8)).status, 201);

    assert.strictEqual(await stockNow(), 20);
    await assertLedger(10, 3);
  });

  test('stock matches history when an adjustment is in the middle', async () => {
    assert.strictEqual((await send('restock', 5)).status, 201);

    const adjustment = await api
      .post(`/api/inventory/${product.id}/adjustment`)
      .send({ countedStock: 4, reason: 'audit' });
    assert.strictEqual(adjustment.status, 201);
    assert.strictEqual(adjustment.body.quantity, -11);

    assert.strictEqual((await send('damage', 1)).status, 201);

    assert.strictEqual(await stockNow(), 3);
    await assertLedger(10, 3);
  });

  test('damaging all remaining stock reaches exactly zero', async () => {
    assert.strictEqual((await send('damage', 10)).status, 201);
    assert.strictEqual(await stockNow(), 0);
    await assertLedger(10, 1);
  });
});

describe('rejected operations change nothing', () => {
  test('damage larger than stock is a 409', async () => {
    assert.strictEqual((await send('damage', 11)).status, 409);
    await assertLedger(10, 0);
  });

  for (const action of ['restock', 'damage']) {
    test(`${action} on an archived product is a 409`, async () => {
      await Product.updateOne({ _id: product.id }, { isActive: false });
      assert.strictEqual((await send(action, 1)).status, 409);
      await assertLedger(10, 0);
    });

    test(`${action} rejects bad quantities with a 400`, async () => {
      for (const quantity of [0, -1, 1.5, '5', null]) {
        const response = await send(action, quantity);
        assert.strictEqual(response.status, 400, `quantity ${quantity}`);
      }
      await assertLedger(10, 0);
    });
  }
});

describe('rollback', () => {
  for (const action of ['restock', 'damage']) {
    test(`${action}: failed movement save undoes the stock change`, async (t) => {
      t.mock.method(InventoryMovement.prototype, 'save', async () => {
        throw new Error('forced failure');
      });

      assert.strictEqual((await send(action, 4)).status, 500);
      await assertLedger(10, 0);
    });
  }
});

describe('concurrency', () => {
  test('two damages that cannot both fit: one wins, one gets 409', async () => {
    const responses = await Promise.all([send('damage', 7), send('damage', 7)]);

    assert.deepStrictEqual(responses.map((r) => r.status).sort(), [201, 409]);
    assert.strictEqual(await stockNow(), 3);
    await assertLedger(10, 1);
  });

  test('simultaneous restocks all count and the history chains', async () => {
    const responses = await Promise.all([1, 2, 3].map((n) => send('restock', n)));

    assert.deepStrictEqual(responses.map((r) => r.status), [201, 201, 201]);
    assert.strictEqual(await stockNow(), 16);
    await assertLedger(10, 3);
  });
});