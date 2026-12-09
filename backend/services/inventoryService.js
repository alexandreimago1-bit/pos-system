const mongoose = require('mongoose');
const Product = require('../models/Product');

const InventoryMovement = require('../models/InventoryMovement');

const restockProduct = async (input) => {
  const productId = input.productId;
  const quantity = input.quantity;
  const reason = input.reason;

  const session = await mongoose.startSession();
  let savedMovement;
  try {
    await session.withTransaction(async () => {
      const product = await Product.findById(productId).session(session);

      if (!product) {
        const error = new Error('Product not found');
        error.statusCode = 404;
        throw error;
      } else if (!product.isActive) {
        const error = new Error('Conflict Error');
        error.statusCode = 409;
        throw error;
      }
      const stockBefore = product.stock;
      const stockAfter = stockBefore + quantity;
      const updateResult = await Product.updateOne(
        { _id: productId, isActive: true },
        { $inc: { stock: quantity } },
        { session },
      );

      if (updateResult.modifiedCount !== 1) {
        throw new Error('Product stock was not updated');
      }

      savedMovement = await InventoryMovement({
        product: productId,
        type: 'restock',
        quantity: quantity,
        stockBefore: stockBefore,
        stockAfter: stockAfter,
        reason: reason, 
      }).save({ session });
    });
    return savedMovement; 
  } finally {
    await session.endSession();
  }};

const damageProduct = async (input) => {
  const productId = input.productId;
  const quantity = input.quantity;
  const reason = input.reason;
  
  const session = await mongoose.startSession();
  let savedMovement;
  try {
    await session.withTransaction(async () => {
      const product = await Product.findById(productId).session(session);

      if (!product) {
        const error = new Error('Product not found');
        error.statusCode = 404;
        throw error;
      } else if (!product.isActive) {
        const error = new Error('Archived products cannot be damaged');
        error.statusCode = 409;
        throw error;
      }
      const stockBefore = product.stock;
      if (stockBefore < quantity) {
        const error = new Error('Insufficient stock for damage');
        error.statusCode = 409;
        throw error;
      }

      const movementQuantity = -quantity;
      const stockAfter = stockBefore + movementQuantity;
      const updateResult = await Product.updateOne(
        { _id: productId, isActive: true, stock: { $gte: quantity } },
        { $inc: { stock: movementQuantity } },
        { session },
      );

      if (updateResult.modifiedCount !== 1) {
        const error = new Error('Product stock was not updated');
        error.statusCode = 409;
        throw error;
      }

      savedMovement = await InventoryMovement({
        product: productId,
        type: 'damage',
        quantity: movementQuantity,
        stockBefore: stockBefore,
        stockAfter: stockAfter,
        reason: reason,
      }).save({ session });

    });
    return savedMovement;
  } finally {
    await session.endSession();
  }
};

const getMovements = async (productId) => {
  const filter = productId ? { product: productId } : {};
  const movements = await InventoryMovement.find(filter).sort({ createdAt: -1 });
  return movements;
};

const getLowStockProducts = async (threshold) => {
  const lowStockProducts = await Product.find({
    stock: { $lte: threshold },
    isActive: true,
  });
  return lowStockProducts;
};

const adjustProductStock = async ({ productId, countedStock, reason }) => {
  const product = await Product.findById(productId);
  if (!product) {
    const error = new Error('Product not found');
    error.statusCode = 404;
    throw error;
  }

  const stockBefore = product.stock;
  const quantity = countedStock - stockBefore;

  if (quantity === 0) {
    return null;
  }

  const session = await mongoose.startSession();
  let savedMovement;
  try {
    await session.withTransaction(async () => {
      const updateResult = await Product.updateOne(
        { _id: productId, stock: stockBefore },
        { $set: { stock: countedStock } },
        { session, runValidators: true },
      );

      if (updateResult.modifiedCount !== 1) {
        const error = new Error('Product stock changed during adjustment');
        error.statusCode = 409;
        throw error;
      }

      savedMovement = await new InventoryMovement({
        product: productId,
        type: 'adjustment',
        quantity: quantity,
        stockBefore: stockBefore,
        stockAfter: countedStock,
        reason,
      }).save({ session });
    });
    return savedMovement;
  } finally {
    await session.endSession();
  }
};

module.exports = { restockProduct, damageProduct, getMovements, getLowStockProducts, adjustProductStock };