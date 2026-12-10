const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const supertest = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');
const connectDB = require('../config/db');
const Product = require('../models/Product');
const InventoryMovement = require('../models/InventoryMovement');

const api = supertest(app);

const newProduct = (stock) => ({
  name: 'Opening Product',
  barcode: 'OPENING-1',
  priceInCentavos: 1000,
  stock,
});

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
});

after(async () => {
  await mongoose.connection.close();
});

describe('opening movement on product creation', () => {
  test('stock above zero records one correct movement', async () => {
    const response = await api.post('/api/products').send(newProduct(15));

    assert.strictEqual(response.status, 201);
    assert.strictEqual(response.body.stock, 15);

    const movements = await InventoryMovement.find({});
    assert.strictEqual(movements.length, 1);
    assert.strictEqual(movements[0].product.toString(), response.body.id);
    assert.strictEqual(movements[0].type, 'opening');
    assert.strictEqual(movements[0].quantity, 15);
    assert.strictEqual(movements[0].stockBefore, 0);
    assert.strictEqual(movements[0].stockAfter, 15);
    assert.strictEqual(movements[0].reason, 'Opening balance');
  });

  for (const stock of [0, undefined]) {
    test(`stock ${stock} records no movement`, async () => {
      const response = await api.post('/api/products').send(newProduct(stock));

      assert.strictEqual(response.status, 201);
      assert.strictEqual(response.body.stock, 0);
      assert.strictEqual(await InventoryMovement.countDocuments(), 0);
    });
  }

  test('failed movement save leaves no product', async (t) => {
    t.mock.method(InventoryMovement.prototype, 'save', async () => {
      throw new Error('forced failure');
    });

    const response = await api.post('/api/products').send(newProduct(15));

    assert.strictEqual(response.status, 500);
    assert.strictEqual(await Product.countDocuments(), 0);
  });

  test('duplicate barcode is a 409 and adds no movement', async () => {
    await api.post('/api/products').send(newProduct(15)).expect(201);
    await api.post('/api/products').send(newProduct(5)).expect(409);

    assert.strictEqual(await Product.countDocuments(), 1);
    assert.strictEqual(await InventoryMovement.countDocuments(), 1);
  });

  test('client cannot create an archived product', async () => {
    const response = await api
      .post('/api/products')
      .send({ ...newProduct(1), isActive: false });

    assert.strictEqual(response.status, 201);
    assert.strictEqual(response.body.isActive, true);
  });
});

describe('opening movement model rules', () => {
  const movement = (fields) =>
    new InventoryMovement({
      product: new mongoose.Types.ObjectId(),
      type: 'opening',
      quantity: 5,
      stockBefore: 0,
      stockAfter: 5,
      reason: 'Opening balance',
      ...fields,
    });

  test('accepts a valid opening movement', async () => {
    await assert.doesNotReject(movement({}).validate());
  });

  test('rejects a negative quantity', async () => {
    await assert.rejects(
      movement({ quantity: -5, stockBefore: 5, stockAfter: 0 }).validate(),
    );
  });

  test('rejects a stockBefore other than 0', async () => {
    await assert.rejects(movement({ stockBefore: 3, stockAfter: 8 }).validate());
  });
});