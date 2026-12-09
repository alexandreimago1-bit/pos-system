const app = require('../app');
const supertest = require('supertest');
const Product = require('../models/Product');
const InventoryMovement = require('../models/InventoryMovement');
const mongoose = require('mongoose');
const { test, before, after, beforeEach } = require('node:test');
const connectDB = require('../config/db');
const assert = require('node:assert');
const helper = require('./test_helper');
const { LOW_STOCK_DEFAULT } = require('../config/env');

const api = supertest(app);

before(async () => {
  await connectDB();
  if (mongoose.connection.name !== 'pos_test') {
    throw new Error(`Tests must run on pos_test, got ${mongoose.connection.name}`);
  }
});

beforeEach(async () => {
  await Product.deleteMany({});
  await InventoryMovement.deleteMany({});
  await Product.insertMany(helper.initialProducts);
});

test('returns all inventory movements', async () => {
  const product = await Product.findOne({});

  await InventoryMovement.create([
    {
      product: product.id,
      type: 'restock',
      quantity: 5,
      stockBefore: 10,
      stockAfter: 15,
      reason: 'Supplier delivery',
    },
    {
      product: product.id,
      type: 'damage',
      quantity: -3,
      stockBefore: 15,
      stockAfter: 12,
      reason: 'Damaged items',
    },
  ]);

  const response = await api.get('/api/inventory/movements');

  assert.strictEqual(response.status, 200);
  assert.ok(Array.isArray(response.body));
  assert.strictEqual(response.body.length, 2);
  assert(response.body.every(movement => movement.product === product.id));
});

test('returns inventory movements newest first', async () => {
  const product = await Product.findOne({});
  const olderCreatedAt = new Date('2026-01-01T10:00:00.000Z');
  const newerCreatedAt = new Date('2026-01-02T10:00:00.000Z');

  await InventoryMovement.create([
    {
      product: product.id,
      type: 'restock',
      quantity: 5,
      stockBefore: 10,
      stockAfter: 15,
      reason: 'Older movement',
      createdAt: olderCreatedAt,
    },
    {
      product: product.id,
      type: 'damage',
      quantity: -3,
      stockBefore: 15,
      stockAfter: 12,
      reason: 'Newer movement',
      createdAt: newerCreatedAt,
    },
  ]);

  const response = await api.get('/api/inventory/movements');

  assert.strictEqual(response.status, 200);
  assert.strictEqual(response.body[0].reason, 'Newer movement');
  assert.strictEqual(response.body[0].createdAt, newerCreatedAt.toISOString());
  assert.ok(Array.isArray(response.body));
  assert.strictEqual(response.body[1].reason, 'Older movement');
  assert.strictEqual(response.body[1].createdAt, olderCreatedAt.toISOString());
});

test('filters inventory movements by product ID', async () => {
  const products = await Product.find({});
  const [productA, productB] = products;

  await InventoryMovement.create([
    {
      product: productA.id,
      type: 'restock',
      quantity: 10,
      stockBefore: 0,
      stockAfter: 10,
      reason: 'Supplier delivery',
    },
    {
      product: productB.id,
      type: 'restock',
      quantity: 20,
      stockBefore: 0,
      stockAfter: 20,
      reason: 'Supplier delivery',
    },
  ]);

  const responseA = await api.get(`/api/inventory/movements?productId=${productA.id}`);

  assert.strictEqual(responseA.status, 200);
  assert.ok(Array.isArray(responseA.body));
  assert.strictEqual(responseA.body.length, 1);
  assert.strictEqual(responseA.body[0].product, productA.id);

  const responseB = await api.get(`/api/inventory/movements?productId=${productB.id}`);

  assert.strictEqual(responseB.status, 200);
  assert.ok(Array.isArray(responseB.body));
  assert.strictEqual(responseB.body.length, 1);
  assert.strictEqual(responseB.body[0].product, productB.id);
});

test('rejects an invalid product ID', async () => {
  const response = await api.get('/api/inventory/movements?productId=invalid-id');

  assert.strictEqual(response.status, 400);
  assert.deepStrictEqual(response.body, { error: 'Invalid productId' });
});

test('returns an empty array when no movements exist for a product', async () => {
  const product = await Product.findOne({});
  const response = await api.get(`/api/inventory/movements?productId=${product.id}`);

  assert.strictEqual(response.status, 200);
  assert.ok(Array.isArray(response.body));
  assert.strictEqual(response.body.length, 0);
});

test('active products below the low-stock threshold are returned', async () => {
  const product = await Product.create({
    name: 'Low Stock Product',
    barcode: 'LOW-STOCK-001',
    priceInCentavos: 1000,
    stock: 5,
  });

  const response = await api
    .get('/api/inventory/low-stock')
    .expect(200);

  const returnedProduct = response.body.find((item) => item.id === product.id);

  assert.ok(returnedProduct);
  assert.strictEqual(returnedProduct.stock, 5);

});

test('active products exactly at the low-stock threshold are returned', async () => {
  const product = await Product.create({
    name: 'Exact Threshold Product',
    barcode: 'LOW-STOCK-002',
    priceInCentavos: 1000,
    stock: LOW_STOCK_DEFAULT,
  });

  const response = await api
    .get('/api/inventory/low-stock')
    .expect(200);

  const returnedProduct = response.body.find(
    (item) => item.id === product.id,
  );

  assert.ok(returnedProduct);
  assert.strictEqual(returnedProduct.stock, LOW_STOCK_DEFAULT);
});

test('active products above the low-stock threshold are excluded', async () => {
  const product = await Product.create({
    name: 'Above Threshold Product',
    barcode: 'LOW-STOCK-003',
    priceInCentavos: 1000,
    stock: LOW_STOCK_DEFAULT + 5,
  });

  const response = await api
    .get('/api/inventory/low-stock')
    .expect(200);

  const returnedProduct = response.body.find(
    (item) => item.id === product.id,
  );

  assert.strictEqual(returnedProduct, undefined);
});

test('archived products below the low-stock threshold are excluded', async () => {
  const product = await Product.create({
    name: 'Archived Low Stock Product',
    barcode: 'LOW-STOCK-004',
    priceInCentavos: 1000,
    stock: 5,
    isActive: false,
  });

  const response = await api
    .get('/api/inventory/low-stock')
    .expect(200);

  const returnedProduct = response.body.find(
    (item) => item.id === product.id,
  );

  assert.strictEqual(returnedProduct, undefined);
});

test('multiple active low-stock products are returned', async () => {
  const products = await Product.insertMany([
    {
      name: 'Low Stock Product A',
      barcode: 'LOW-STOCK-005',
      priceInCentavos: 1000,
      stock: 3,
    },
    {
      name: 'Low Stock Product B',
      barcode: 'LOW-STOCK-006',
      priceInCentavos: 1000,
      stock: 8,
    },
  ]);

  const response = await api
    .get('/api/inventory/low-stock')
    .expect(200);

  const returnedIds = response.body.map((item) => item.id);

  for (const product of products) {
    assert.ok(returnedIds.includes(product.id));
  }
});

test('empty array is returned when no products qualify as low stock', async () => {
  await Product.updateMany(
    {},
    { $set: { stock: LOW_STOCK_DEFAULT + 1 } },
  );

  const response = await api
    .get('/api/inventory/low-stock')
    .expect(200);

  assert.deepStrictEqual(response.body, []);
});

test('low-stock endpoint does not modify inventory data', async () => {
  const activeProduct = await Product.create({
    name: 'Read Only Active Product',
    barcode: 'LOW-STOCK-READ-001',
    priceInCentavos: 1000,
    stock: 5,
    isActive: true,
  });

  const archivedProduct = await Product.create({
    name: 'Read Only Archived Product',
    barcode: 'LOW-STOCK-READ-002',
    priceInCentavos: 1000,
    stock: 4,
    isActive: false,
  });

  const movementsBefore = await InventoryMovement.countDocuments({});

  await api
    .get('/api/inventory/low-stock')
    .expect(200);

  const activeProductAfter = await Product.findById(activeProduct.id);
  const archivedProductAfter = await Product.findById(archivedProduct.id);
  const movementsAfter = await InventoryMovement.countDocuments({});

  assert.strictEqual(activeProductAfter.stock, 5);
  assert.strictEqual(activeProductAfter.isActive, true);

  assert.strictEqual(archivedProductAfter.stock, 4);
  assert.strictEqual(archivedProductAfter.isActive, false);

  assert.strictEqual(movementsAfter, movementsBefore);
});

after(async () => {
  await mongoose.connection.close();
});
