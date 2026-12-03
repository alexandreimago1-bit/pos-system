const inventoryService = require('../services/inventoryService');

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
  if (!Number.isInteger(quantity) || quantity >= 0 ) {
    return res.status(400).json({ error: 'quantity must be negative' });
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
module.exports = { restockController, damageController };