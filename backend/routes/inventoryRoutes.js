const router = require('express').Router();
const inventoryController = require('../controllers/inventoryController');


router.post('/:productId/restock', inventoryController.restockController);
router.post('/:productId/damage', inventoryController.damageController);
router.get('/movements', inventoryController.getMovementsController);

module.exports = router;