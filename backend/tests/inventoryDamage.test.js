const Product = require('../models/Product');
const InventoryMovement = require('../models/InventoryMovement');
const mongoose = require('mongoose');
const { test, before, after, beforeEach, describe } = require('node:test');
const connectDB = require('../config/db');
const helper = require('./test_helper');
const supertest = require('supertest');
const app = require('../app');
const api = supertest(app);
const assert = require('assert');

before(async () => {
  await connectDB();
  if (mongoose.connection.name !== 'pos_test') {
    throw new Error(`Tests must run on pos_test, got ${mongoose.connection.name}`);
  }
});

describe('POST /api/inventory/:productId/damage', () => {
  beforeEach(async () => {
    await Product.deleteMany({});
    await InventoryMovement.deleteMany({});
    await Product.insertMany(helper.initialProducts);
  });

  test('reduces stock and records a negative movement', async () => {
    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });
    const response = await api.post(`/api/inventory/${product._id}/damage`).send({
      quantity: 5,
      reason: 'Damaged during transport',
    });

    const updatedProduct = await Product.findById(product.id);
    const movement = await InventoryMovement.findOne({ product: product.id });
    
    assert.strictEqual(response.status, 201);
    assert.strictEqual(response.body.type, 'damage');
    assert.strictEqual(updatedProduct.stock, product.stock - 5);
    assert.ok(movement);
    assert.strictEqual(movement.type, 'damage');
    assert.strictEqual(movement.quantity, -5);
    assert.strictEqual(movement.reason, 'Damaged during transport');
    assert.strictEqual(movement.stockBefore, product.stock);
    assert.strictEqual(movement.stockAfter, updatedProduct.stock);
  });
    
  test('allows damage equal to available stock and reduces stock to zero', async () => {
    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });
    
    const response = await api.post(`/api/inventory/${product._id}/damage`).send({
      quantity: product.stock,
      reason: 'All stock damaged',
    });

    const updatedProduct = await Product.findById(product.id);
    const movement = await InventoryMovement.findOne({ product: product.id });

    assert.strictEqual(response.status, 201);
    assert.strictEqual(updatedProduct.stock, 0);
    assert.ok(movement);
    assert.strictEqual(movement.type, 'damage');
    assert.strictEqual(movement.quantity, -product.stock);
    assert.strictEqual(movement.stockBefore, product.stock);
    assert.strictEqual(movement.stockAfter, updatedProduct.stock);
  });

  test('rejects damage to archived products without changing database state', async () => {
    const archivedProduct = await Product.findOne({ barcode: 'TEST-BARCODE-1' });
    archivedProduct.isActive = false;
    await archivedProduct.save();

    const response = await api
      .post(`/api/inventory/${archivedProduct._id}/damage`)
      .send({
        quantity: 5,
        reason: 'Damaged during transport',
      });

    const updatedProduct = await Product.findById(archivedProduct.id);
    const movement = await InventoryMovement.findOne({ product: archivedProduct.id });

    assert.strictEqual(response.status,409);
    assert.strictEqual(updatedProduct.isActive, false);
    assert.strictEqual(updatedProduct.stock, archivedProduct.stock);
    assert.strictEqual(movement, null);
  });

  test('rejects damage exceeding stock without changing database state', async () => {
    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });

    const response = await api
      .post(`/api/inventory/${product._id}/damage`)
      .send({
        quantity: 20,
        reason: 'Damaged during transport',
      });

    const updatedProduct = await Product.findById(product.id);
    const movement = await InventoryMovement.findOne({ product: product.id });

    assert.strictEqual(response.status, 409);
    assert.strictEqual(updatedProduct.stock, product.stock);
    assert.strictEqual(movement, null);
  });

  test('rejects invalid quantities and reasons without changing database state', async () => {
    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });

    const invalidInputs = [
      { quantity: -5, reason: 'Damaged goods' },
      { quantity: 0, reason: 'Damaged goods' },
      { quantity: 2.5, reason: 'Damaged goods' },
      { reason: 'Damaged goods' },
      { quantity: 5, reason: '' },
      { quantity: 5 },
    ];
    for (const input of invalidInputs) {
      const response = await api
        .post(`/api/inventory/${product.id}/damage`)
        .send(input);

      assert.strictEqual(response.status, 400);

      const updatedProduct = await Product.findById(product.id);

      assert.strictEqual(updatedProduct.stock, product.stock);
      
      const movement = await InventoryMovement.findOne({ product: product.id });
      assert.strictEqual(movement, null);
    }
  });

  test('returns 404 for a missing product and 400 for a malformed product ID', async () => {
    const missingProductId = new mongoose.Types.ObjectId();
    const malformedProductId = 'not-a-valid-object-id';

    const missingResponse = await api
      .post(`/api/inventory/${missingProductId}/damage`)
      .send({
        quantity: 5,
        reason: 'Damaged goods',
      });

    assert.strictEqual(missingResponse.status, 404);
    const malformedResponse = await api
      .post(`/api/inventory/${malformedProductId}/damage`)
      .send({
        quantity: 5,
        reason: 'Damaged goods',
      });
    assert.strictEqual(malformedResponse.status, 400);

    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });
    assert.strictEqual(product.stock, 10);

    const movement = await InventoryMovement.findOne({ product: product.id });
    assert.strictEqual(movement, null);
  });

  test('rolls back the stock update if movement creation fails', async () => {
    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });
    const originalSave = InventoryMovement.prototype.save;

    InventoryMovement.prototype.save = async function () {
      throw new Error('Simulated movement creation failure');
    };

    try {
      const response = await api
        .post(`/api/inventory/${product.id}/damage`)
        .send({
          quantity: 5,
          reason: 'Damaged goods',
        });
      
      const updatedProduct = await Product.findById(product.id);
      const movement = await InventoryMovement.findOne({ product: product.id });

      assert.strictEqual(response.status, 500);
      assert.strictEqual(updatedProduct.stock, product.stock);
      assert.strictEqual(movement, null);
    } finally {
      InventoryMovement.prototype.save = originalSave;
    }
  });

  test('prevents concurrent damage requests from reducing stock below zero', async () => {
    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });
    const responses = await Promise.all([
      api.post(`/api/inventory/${product.id}/damage`).send({
        quantity: 6,
        reason: 'Damaged goods - request 1',
      }),
      api.post(`/api/inventory/${product.id}/damage`).send({
        quantity: 6,
        reason: 'Damaged goods - request 2',
      }),
    ]);
    const updatedProduct = await Product.findById(product.id);
    const movements = await InventoryMovement.find({
      product: product.id,
      type: 'damage',
    });
    const statuses = responses.map((response) => response.status).sort();
    assert.deepStrictEqual(statuses, [201,409]);
    assert.strictEqual(updatedProduct.stock, 4);
    assert.strictEqual(movements.length, 1);
    assert.strictEqual(movements[0].quantity, -6);
  });
});

after(async () => {
  await mongoose.connection.close();
});
