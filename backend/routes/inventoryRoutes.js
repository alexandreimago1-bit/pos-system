const router = require('express').Router();
const inventoryController = require('../controllers/inventoryController');


router.post('/:productId/restock', inventoryController.restockController);
router.post('/:productId/damage', inventoryController.damageController);
router.post('/:productId/adjustment', inventoryController.adjustmentController);
router.get('/movements', inventoryController.getMovementsController);
router.get('/low-stock', inventoryController.lowStockController);

module.exports = router;