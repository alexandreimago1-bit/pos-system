const app = require('../app');
const supertest = require('supertest');
const Product = require('../models/Product');
const InventoryMovement = require('../models/InventoryMovement');
const mongoose = require('mongoose');
const { test, before, after, beforeEach, describe } = require('node:test');
const connectDB = require('../config/db');
const assert = require('node:assert');
const helper = require('./test_helper');

const api = supertest(app);

before(async () => {
  await connectDB();
  if (mongoose.connection.name !== 'pos_test') {
    throw new Error(`Tests must run on pos_test, got ${mongoose.connection.name}`);
  }
});

describe('POST /api/inventory/:productId/restock', () => {
  beforeEach(async () => {
    await Product.deleteMany({});
    await InventoryMovement.deleteMany({});
    await Product.insertMany(helper.initialProducts);
  });

  test('restocks a product and returns the created movement', async () => {
    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });

    const response = await api.post(`/api/inventory/${product.id}/restock`)
      .send({
        quantity: 5,
        reason: 'Supplier Delivery',
      });
    const updatedProduct = await Product.findById(product.id);
    const savedMovement = await InventoryMovement.findOne({
      product: product.id,
    });
    const movements = await InventoryMovement.find({
      product: product.id,
    });
    assert.strictEqual(response.status, 201);

    assert.strictEqual(updatedProduct.stock, 15);
    assert(savedMovement);
    assert.strictEqual(movements.length, 1);

    assert.strictEqual(savedMovement.stockAfter, 15);

    assert.strictEqual(response.body.product, product.id);
    assert.strictEqual(response.body.type, 'restock');
    assert.strictEqual(response.body.quantity, 5);
    assert.strictEqual(response.body.stockBefore, 10);
    assert.strictEqual(response.body.stockAfter,15);
    assert.strictEqual(response.body.reason, 'Supplier Delivery');


  });
  test('rejects invalid input without changing stock or movements', async () => {
    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });

    const response = await api.post(`/api/inventory/${product.id}/restock`)
      .send({
        reason: 'Supplier Delivery',
      });
    const updatedProduct = await Product.findById(product.id);
    const movements = await InventoryMovement.find({
      product: product.id,
    });
    assert.strictEqual(updatedProduct.stock, 10);
    assert.strictEqual(movements.length, 0);
    assert.strictEqual(response.status, 400);
  });
  test('rejects movements with null quantity', async () => {
    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });

    const response = await api.post(`/api/inventory/${product.id}/restock`)
      .send({
        quantity: null,
        reason: 'Supplier Delivery',
      });
    const updatedProduct = await Product.findById(product.id);
    const movements = await InventoryMovement.find({
      product: product.id,
    });
    assert.strictEqual(updatedProduct.stock, 10);
    assert.strictEqual(movements.length, 0);
    assert.strictEqual(response.status, 400);
  });
  test('rejects movements with zero quantity', async () => {
    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });

    const response = await api.post(`/api/inventory/${product.id}/restock`)
      .send({
        quantity: 0,
        reason: 'Supplier Delivery',
      });
    const updatedProduct = await Product.findById(product.id);
    const movements = await InventoryMovement.find({
      product: product.id,
    });
    assert.strictEqual(updatedProduct.stock, 10);
    assert.strictEqual(movements.length, 0);
    assert.strictEqual(response.status, 400);
  });
  test('rejects movements with negative quantity', async () => {
    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });

    const response = await api.post(`/api/inventory/${product.id}/restock`)
      .send({
        quantity: -5,
        reason: 'Supplier Delivery',
      });
    const updatedProduct = await Product.findById(product.id);
    const movements = await InventoryMovement.find({
      product: product.id,
    });
    assert.strictEqual(updatedProduct.stock, 10);
    assert.strictEqual(movements.length, 0);
    assert.strictEqual(response.status, 400);
  });
  test('rejects movements with decimal quantity', async () => {
    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });

    const response = await api.post(`/api/inventory/${product.id}/restock`)
      .send({
        quantity: 5.5,
        reason: 'Supplier Delivery',
      });
    const updatedProduct = await Product.findById(product.id);
    const movements = await InventoryMovement.find({
      product: product.id,
    });
    assert.strictEqual(updatedProduct.stock, 10);
    assert.strictEqual(movements.length, 0);
    assert.strictEqual(response.status, 400);
  });
  test('rejects restock with a missing reason', async () => {
    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });

    const response = await api.post(`/api/inventory/${product.id}/restock`)
      .send({
        quantity: 5,
      });
    const updatedProduct = await Product.findById(product.id);
    const movements = await InventoryMovement.find({
      product: product.id,
    });
    assert.strictEqual(updatedProduct.stock, 10);
    assert.strictEqual(movements.length, 0);
    assert.strictEqual(response.status, 400);
  });
  test('rejects restock with an empty reason', async () => {
    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });

    const response = await api.post(`/api/inventory/${product.id}/restock`)
      .send({
        quantity: 5,
        reason: '',
      });
    const updatedProduct = await Product.findById(product.id);
    const movements = await InventoryMovement.find({
      product: product.id,
    });
    assert.strictEqual(updatedProduct.stock, 10);
    assert.strictEqual(movements.length, 0);
    assert.strictEqual(response.status, 400);
  });
  test('rejects restock with a whitespace-only reason', async () => {
    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });

    const response = await api.post(`/api/inventory/${product.id}/restock`)
      .send({
        quantity: 5,
        reason: '   ',
      });
    const updatedProduct = await Product.findById(product.id);
    const movements = await InventoryMovement.find({
      product: product.id,
    });
    assert.strictEqual(updatedProduct.stock, 10);
    assert.strictEqual(movements.length, 0);
    assert.strictEqual(response.status, 400);
  });
  test('returns 404 for a missing product without changing database state', async () => {
    const missingProductId = new mongoose.Types.ObjectId();

    const response = await api.post(`/api/inventory/${missingProductId}/restock`)
      .send({
        quantity: 5,
        reason: 'Supplier Delivery',
      });
    const products = await Product.find({});
    const movements = await InventoryMovement.find({});

    assert.strictEqual(response.status, 404);
    assert.strictEqual(products.length, 2);
    assert.strictEqual(movements.length, 0);
  });
  test('returns 400 for a malformed product ID', async () => {
    const malformedId = 'invalid-id';
    const response = await api.post(`/api/inventory/${malformedId}/restock`)
      .send({
        quantity: 5,
        reason: 'Supplier Delivery',
      });
    const products = await Product.find({});
    const movements = await InventoryMovement.find({});

    assert.strictEqual(response.status, 400);
    assert.strictEqual(products.length, 2);
    assert.strictEqual(movements.length, 0);
  });
  test('returns 409 for an archived product without changing database state', async () => {
    const archivedProduct = await Product.findOne({ barcode: 'TEST-BARCODE-1' });
    archivedProduct.isActive = false;
    await archivedProduct.save();

    const response = await api.post(`/api/inventory/${archivedProduct.id}/restock`)
      .send({
        quantity: 5,
        reason: 'Supplier Delivery',
      });
    const products = await Product.find({});
    const movements = await InventoryMovement.find({});
    const updatedArchivedProduct = await Product.findById(archivedProduct.id);

    assert.strictEqual(response.status, 409);
    assert.strictEqual(updatedArchivedProduct.stock, 10);
    assert.strictEqual(updatedArchivedProduct.isActive, false);
    assert.strictEqual(products.length, 2);
    assert.strictEqual(movements.length, 0);
  });
  test('rolls back the stock update if movement creation fails', async (t) => {
    const product = await Product.findOne({ barcode: 'TEST-BARCODE-1' });

    t.mock.method(InventoryMovement.prototype, 'save', async () => {
      throw new Error('Simulated movement creation failure');
    });

    const response = await api.post(`/api/inventory/${product.id}/restock`)
      .send({
        quantity: 5,
        reason: 'Supplier Delivery',
      });

    const updatedProduct = await Product.findById(product.id);
    const movements = await InventoryMovement.find({ product: product.id });

    assert.strictEqual(response.status, 500);
    assert.strictEqual(updatedProduct.stock, 10);
    assert.strictEqual(movements.length, 0);
  });
});

after(async () => {
  await mongoose.connection.close();
});
