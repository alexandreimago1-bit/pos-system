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

  

module.exports = { restockProduct };