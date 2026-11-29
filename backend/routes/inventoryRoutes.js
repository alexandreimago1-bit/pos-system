const router = require('express').Router();
const inventoryController = require('../controllers/inventoryController');


router.post('/:productId/restock', inventoryController.restockController);

module.exports = router;