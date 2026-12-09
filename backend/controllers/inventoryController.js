const { default: mongoose } = require('mongoose');
const inventoryService = require('../services/inventoryService');
const { LOW_STOCK_DEFAULT } = require('../config/env');

const restockController = async (req, res ) => {

  const { quantity, reason } = req.body ?? {};

  if (!Number.isInteger(quantity) || quantity <= 0 ) {
    return res.status(400).json({ error: 'quantity must be positive' });
  }
  if (typeof reason !== 'string' || reason.trim() === '') {
    return res.status(400).json({ error: 'reason is required' });
  }
  const movement = await inventoryService.restockProduct({
    productId: req.params.productId,
    quantity,
    reason: reason.trim(),
  });
  return res.status(201).json(movement);
};

const damageController = async (req, res) => {
  const { quantity, reason } = req.body ?? {};
  if (!Number.isInteger(quantity) || quantity <= 0) {
    return res.status(400).json({ error: 'quantity must be positive' });
  }
  if (typeof reason !== 'string' || reason.trim() === '') {
    return res.status(400).json({ error: 'reason is required' });
  }
  const movement = await inventoryService.damageProduct({
    productId: req.params.productId,
    quantity,
    reason: reason.trim(),
  });
  return res.status(201).json(movement);
};

const getMovementsController = async (req, res) => {
  const productId = req.query.productId;
  
  if (productId && !mongoose.isValidObjectId(productId)) {
    return res.status(400).json( { error: 'Invalid productId' } );
  }

  const movements = await inventoryService.getMovements(productId);
  return res.status(200).json(movements);
};

const lowStockController = async (req, res) => {
  const lowStockProducts = await inventoryService.getLowStockProducts(LOW_STOCK_DEFAULT);
  return res.status(200).json(lowStockProducts);
};

const adjustmentController = async (req, res) => {
  const { countedStock, reason } = req.body ?? {};
  const productId = req.params.productId;

  if (productId && !mongoose.isValidObjectId(productId)) {
    return res.status(400).json({ error: 'Invalid productId' });
  }
  if (!Number.isInteger(countedStock) || countedStock < 0) {
    return res.status(400).json({ error: 'countedStock must be a non-negative integer' });
  }
  if (typeof reason !== 'string' || reason.trim() === '') {
    return res.status(400).json({ error: 'reason is required' });
  }

  const movement = await inventoryService.adjustProductStock({
    productId,
    countedStock,
    reason: reason.trim(),
  });

  if (!movement) {
    return res.status(200).json({ message: 'Stock already matches countedStock' });
  }

  return res.status(201).json(movement);
};

module.exports = { restockController, damageController, getMovementsController, lowStockController, adjustmentController };