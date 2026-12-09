
const Product = require('../models/Product');
const InventoryMovement = require('../models/InventoryMovement');
const mongoose = require('mongoose');
const { test, before, after, beforeEach, describe } = require('node:test');
const connectDB = require('../config/db');
const helper = require('./test_helper');
const supertest = require('supertest');
const app = require('../app');
const assert = require('node:assert');

const api = supertest(app);

before(async () => {
  await connectDB();

  if (mongoose.connection.name !== 'pos_test') {
    throw new Error(`Tests must run on pos_test, got ${mongoose.connection.name}`);
  }
});

describe('POST /api/inventory/:productId/adjustment', () => {
  beforeEach(async () => {
    await Product.deleteMany({});
    await InventoryMovement.deleteMany({});
    await Product.insertMany(helper.initialProducts);
  });

  test('increases stock when physical count is higher', async () => {
    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });

    const response = await api
      .post(`/api/inventory/${product.id}/adjustment`)
      .send({
        countedStock: 15,
        reason: 'Physical inventory count',
      });

    const updatedProduct = await Product.findById(product.id);
    const movement = await InventoryMovement.findOne({ product: product.id });

    assert.strictEqual(response.status, 201);
    assert.strictEqual(updatedProduct.stock, 15);
    assert.ok(movement);
    assert.strictEqual(movement.type, 'adjustment');
    assert.strictEqual(movement.quantity, 5);
    assert.strictEqual(movement.stockBefore, 10);
    assert.strictEqual(movement.stockAfter, 15);
    assert.strictEqual(movement.reason, 'Physical inventory count');
  });

  test('decreases stock when physical count is lower', async () => {
    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });

    const response = await api
      .post(`/api/inventory/${product.id}/adjustment`)
      .send({
        countedStock: 7,
        reason: 'Physical inventory count',
      });

    const updatedProduct = await Product.findById(product.id);
    const movement = await InventoryMovement.findOne({ product: product.id });

    assert.strictEqual(response.status, 201);
    assert.strictEqual(updatedProduct.stock, 7);
    assert.ok(movement);
    assert.strictEqual(movement.type, 'adjustment');
    assert.strictEqual(movement.quantity, -3);
    assert.strictEqual(movement.stockBefore, 10);
    assert.strictEqual(movement.stockAfter, 7);
  });

  test('allows adjustment to zero stock', async () => {
    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });

    const response = await api
      .post(`/api/inventory/${product.id}/adjustment`)
      .send({
        countedStock: 0,
        reason: 'Physical inventory count',
      });

    const updatedProduct = await Product.findById(product.id);
    const movement = await InventoryMovement.findOne({ product: product.id });

    assert.strictEqual(response.status, 201);
    assert.strictEqual(updatedProduct.stock, 0);
    assert.ok(movement);
    assert.strictEqual(movement.quantity, -10);
    assert.strictEqual(movement.stockBefore, 10);
    assert.strictEqual(movement.stockAfter, 0);
  });

  test('does not create a movement when physical count matches recorded stock', async () => {
    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });

    const response = await api
      .post(`/api/inventory/${product.id}/adjustment`)
      .send({
        countedStock: 10,
        reason: 'Physical inventory count',
      });

    const updatedProduct = await Product.findById(product.id);
    const movements = await InventoryMovement.find({ product: product.id });

    assert.strictEqual(response.status, 200);
    assert.strictEqual(updatedProduct.stock, 10);
    assert.strictEqual(movements.length, 0);
  });

  test('allows adjustment of archived products', async () => {
    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });

    product.isActive = false;
    await product.save();

    const response = await api
      .post(`/api/inventory/${product.id}/adjustment`)
      .send({
        countedStock: 8,
        reason: 'Archived stock reconciliation',
      });

    const updatedProduct = await Product.findById(product.id);
    const movement = await InventoryMovement.findOne({ product: product.id });

    assert.strictEqual(response.status, 201);
    assert.strictEqual(updatedProduct.stock, 8);
    assert.strictEqual(updatedProduct.isActive, false);
    assert.ok(movement);
    assert.strictEqual(movement.quantity, -2);
    assert.strictEqual(movement.stockBefore, 10);
    assert.strictEqual(movement.stockAfter, 8);
  });

  test('rejects invalid counts and reasons without changing database state', async () => {
    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });

    const invalidInputs = [
      { countedStock: -1, reason: 'Physical count' },
      { countedStock: 2.5, reason: 'Physical count' },
      { countedStock: null, reason: 'Physical count' },
      { reason: 'Physical count' },
      { countedStock: 5, reason: '' },
      { countedStock: 5, reason: '   ' },
      { countedStock: 5 },
    ];

    for (const input of invalidInputs) {
      const response = await api
        .post(`/api/inventory/${product.id}/adjustment`)
        .send(input);

      assert.strictEqual(response.status, 400);

      const updatedProduct = await Product.findById(product.id);
      const movements = await InventoryMovement.find({ product: product.id });

      assert.strictEqual(updatedProduct.stock, 10);
      assert.strictEqual(movements.length, 0);
    }
  });

  test('returns 404 for a missing product and 400 for a malformed product ID', async () => {
    const missingProductId = new mongoose.Types.ObjectId();

    const missingResponse = await api
      .post(`/api/inventory/${missingProductId}/adjustment`)
      .send({
        countedStock: 15,
        reason: 'Physical count',
      });

    assert.strictEqual(missingResponse.status, 404);

    const malformedResponse = await api
      .post('/api/inventory/not-a-valid-id/adjustment')
      .send({
        countedStock: 15,
        reason: 'Physical count',
      });

    assert.strictEqual(malformedResponse.status, 400);

    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });
    const movements = await InventoryMovement.find({});

    assert.strictEqual(product.stock, 10);
    assert.strictEqual(movements.length, 0);
  });

  test('rolls back the stock update if movement creation fails', async (t) => {
    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });

    t.mock.method(InventoryMovement.prototype, 'save', async () => {
      throw new Error('Simulated movement creation failure');
    });

    const response = await api
      .post(`/api/inventory/${product.id}/adjustment`)
      .send({
        countedStock: 15,
        reason: 'Physical count',
      });

    const updatedProduct = await Product.findById(product.id);
    const movements = await InventoryMovement.find({ product: product.id });

    assert.strictEqual(response.status, 500);
    assert.strictEqual(updatedProduct.stock, 10);
    assert.strictEqual(movements.length, 0);
  });

  test('rejects a concurrent adjustment based on stale stock', async () => {
    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });

    const responses = await Promise.all([
      api.post(`/api/inventory/${product.id}/adjustment`).send({
        countedStock: 8,
        reason: 'Physical count request 1',
      }),
      api.post(`/api/inventory/${product.id}/adjustment`).send({
        countedStock: 15,
        reason: 'Physical count request 2',
      }),
    ]);

    const updatedProduct = await Product.findById(product.id);
    const movements = await InventoryMovement.find({
      product: product.id,
      type: 'adjustment',
    });

    const statuses = responses.map((response) => response.status).sort();

    assert.deepStrictEqual(statuses, [201, 409]);
    assert.ok([8, 15].includes(updatedProduct.stock));
    assert.strictEqual(movements.length, 1);
    assert.strictEqual(
      movements[0].stockAfter,
      updatedProduct.stock,
    );
    assert.strictEqual(
      movements[0].stockBefore + movements[0].quantity,
      movements[0].stockAfter,
    );
  });
});

after(async () => {
  await mongoose.connection.close();
});
