const app = require('../app');
const supertest = require('supertest');
const Product = require('../models/Product');
const InventoryMovement = require('../models/InventoryMovement');
const mongoose = require('mongoose');
const { test, before, after, beforeEach } = require('node:test');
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

after(async () => {
  await mongoose.connection.close();
});
