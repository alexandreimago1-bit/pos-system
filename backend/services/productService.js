const mongoose = require('mongoose');
const Product = require('../models/Product');
const InventoryMovement = require('../models/InventoryMovement');

const createProduct = async (input) => {
  const session = await mongoose.startSession();
  let savedProduct;
  try {
    await session.withTransaction(async () => {
      const product = new Product({ name: input.name, barcode: input.barcode, priceInCentavos: input.priceInCentavos, stock: input.stock });
      savedProduct = await product.save({ session });

      if (product.stock > 0) {
        const movement = new InventoryMovement({
          product: product._id,
          type: 'opening',
          quantity: product.stock,
          stockBefore: 0,
          stockAfter: product.stock,
          reason: 'Opening balance',
        });
        await movement.save({ session });
      }
    });
    return savedProduct;
  } finally {
    await session.endSession();
  }
};

module.exports = { createProduct };